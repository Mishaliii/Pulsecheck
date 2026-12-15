const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');

const apiBaseUrl = (process.env.API_BASE_URL || 'http://127.0.0.1:5000/api').replace(/\/+$/, '');
const targetUrl = process.env.VERIFY_TARGET_URL;
const expectedStatus = Number(process.env.VERIFY_EXPECTED_STATUS || 200);

async function request(path, { method = 'GET', body, expected } = {}) {
  let response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new Error(`Could not reach ${apiBaseUrl}. Start the API server first. ${error.message}`);
  }

  const text = response.status === 204 ? '' : await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`${method} ${path} returned non-JSON data (HTTP ${response.status})`);
    }
  }

  if (response.status !== expected) {
    throw new Error(
      `${method} ${path}: expected HTTP ${expected}, received ${response.status}`
      + (data?.message ? `: ${data.message}` : ''),
    );
  }

  return data;
}

function pass(message) {
  console.log(`PASS ${message}`);
}

async function main() {
  if (!targetUrl) {
    throw new Error('Set VERIFY_TARGET_URL to a public HTTP/HTTPS health endpoint you control.');
  }

  let parsedTarget;
  try {
    parsedTarget = new URL(targetUrl);
  } catch {
    throw new Error('VERIFY_TARGET_URL must be a valid public HTTP/HTTPS URL.');
  }
  if (!['http:', 'https:'].includes(parsedTarget.protocol)) {
    throw new Error('VERIFY_TARGET_URL must use HTTP or HTTPS.');
  }
  if (!Number.isInteger(expectedStatus) || expectedStatus < 100 || expectedStatus > 599) {
    throw new Error('VERIFY_EXPECTED_STATUS must be an integer from 100 to 599.');
  }

  let monitorId;
  let monitorDeleted = false;
  const monitorName = `PulseCheck API verification ${Date.now()}`;
  const missingId = randomBytes(12).toString('hex');

  try {
    const health = await request('/health', { expected: 200 });
    assert.equal(health.status, 'ok');
    pass('GET /api/health');

    const initialList = await request('/monitors', { expected: 200 });
    assert.ok(Array.isArray(initialList.monitors));
    for (const field of ['total', 'healthy', 'healthyPercent', 'avgLatencyMs']) {
      assert.equal(typeof initialList.summary?.[field], 'number', `summary.${field} must be a number`);
    }
    pass('GET /api/monitors and summary payload');

    await request('/monitors', {
      method: 'POST',
      body: { name: monitorName, url: 'ftp://invalid.example' },
      expected: 400,
    });
    pass('POST /api/monitors rejects invalid URLs');

    await request('/monitors/not-an-object-id/logs', { expected: 400 });
    pass('invalid MongoDB ObjectIds return 400');

    await request(`/monitors/${missingId}/logs`, { expected: 404 });
    pass('missing monitors return 404');

    const created = await request('/monitors', {
      method: 'POST',
      body: { name: monitorName, url: targetUrl, expectedStatus },
      expected: 201,
    });
    monitorId = created._id;
    assert.ok(monitorId, 'created monitor must include _id');
    assert.equal(created.expectedStatus, expectedStatus);
    pass('POST /api/monitors creates a monitor');

    const updatedName = `${monitorName} updated`;
    const updated = await request(`/monitors/${monitorId}`, {
      method: 'PUT',
      body: { name: updatedName },
      expected: 200,
    });
    assert.equal(updated.name, updatedName);
    pass('PUT /api/monitors/:id updates a monitor');

    const checked = await request(`/monitors/${monitorId}/check`, {
      method: 'POST',
      expected: 200,
    });
    assert.equal(checked.checkLog?.isSuccess, true, checked.checkLog?.errorMessage || 'health check failed');
    assert.equal(checked.checkLog.statusCode, expectedStatus);
    assert.ok(Number.isFinite(checked.checkLog.latencyMs));
    pass('POST /api/monitors/:id/check records a successful health check');

    const logs = await request(`/monitors/${monitorId}/logs`, { expected: 200 });
    assert.ok(Array.isArray(logs));
    assert.ok(logs.length >= 1);
    assert.equal(String(logs[0].monitorId), String(monitorId));
    pass('GET /api/monitors/:id/logs returns check history');

    const listAfterCreate = await request('/monitors', { expected: 200 });
    assert.ok(listAfterCreate.monitors.some((monitor) => monitor._id === monitorId));
    pass('monitor appears in collection read');

    await request(`/monitors/${monitorId}`, { method: 'DELETE', expected: 204 });
    monitorDeleted = true;
    pass('DELETE /api/monitors/:id removes the monitor');

    await request(`/monitors/${monitorId}/logs`, { expected: 404 });
    pass('deleted monitor logs are no longer available');
  } finally {
    if (monitorId && !monitorDeleted) {
      try {
        await request(`/monitors/${monitorId}`, { method: 'DELETE', expected: 204 });
      } catch (error) {
        console.error(`Cleanup failed for monitor ${monitorId}: ${error.message}`);
      }
    }
  }

  console.log('API verification completed successfully.');
}

main().catch((error) => {
  console.error(`API verification failed: ${error.message}`);
  process.exitCode = 1;
});