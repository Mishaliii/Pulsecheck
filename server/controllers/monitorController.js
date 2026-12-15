const axios = require('axios');
const http = require('node:http');
const https = require('node:https');
const { performance } = require('node:perf_hooks');
const CheckLog = require('../models/CheckLog');
const Monitor = require('../models/Monitor');
const { createPinnedLookup, resolvePublicAddresses } = require('../utils/publicTarget');

const activeMonitorOperations = new Set();
const checkAllConcurrency = 4;

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function acquireMonitorOperation(id) {
  if (!/^[\da-f]{24}$/i.test(id)) return () => {};

  const operationId = id.toLowerCase();
  if (activeMonitorOperations.has(operationId)) {
    throw createError('An operation for this monitor is already in progress', 409);
  }

  activeMonitorOperations.add(operationId);
  return () => activeMonitorOperations.delete(operationId);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function validateExpectedStatus(value) {
  if (!Number.isInteger(value) || value < 100 || value > 599) {
    throw createError('Expected status must be a whole number from 100 to 599', 400);
  }
  return value;
}

function getCheckFailureMessage(error) {
  if (error.message === 'Monitor URL must resolve only to public IP addresses') {
    return error.message;
  }

  const code = error.code || error.cause?.code;
  if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
    return 'Health check timed out after 6 seconds.';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return 'The monitor hostname could not be resolved.';
  }
  if (code === 'ECONNREFUSED') {
    return 'The monitored service refused the connection.';
  }
  if (code === 'ECONNRESET') {
    return 'The monitored service closed the connection unexpectedly.';
  }

  return 'Could not complete the request to the monitored service.';
}

function isDatabaseError(error) {
  return error.statusCode === 503
    || ['MongooseError', 'MongoNetworkError', 'MongoServerSelectionError', 'MongoNotConnectedError'].includes(error.name);
}

async function findMonitor(id) {
  const monitor = await Monitor.findById(id);
  if (!monitor) throw createError('Monitor not found', 404);
  return monitor;
}

async function getMonitors(_request, response) {
  const monitors = await Monitor.find().sort({ createdAt: -1 });
  const total = monitors.length;
  const healthy = monitors.filter((monitor) => monitor.status === 'HEALTHY').length;
  const latencies = monitors
    .map((monitor) => monitor.lastLatencyMs)
    .filter((latency) => Number.isFinite(latency));

  response.json({
    monitors,
    summary: {
      total,
      healthy,
      healthyPercent: total ? (healthy / total) * 100 : 0,
      avgLatencyMs: latencies.length
        ? latencies.reduce((sum, latency) => sum + latency, 0) / latencies.length
        : 0,
    },
  });
}

async function getMonitor(request, response) {
  response.json(await findMonitor(request.params.id));
}

async function createMonitor(request, response) {
  const body = request.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const url = typeof body.url === 'string' ? body.url.trim() : '';

  if (!name) throw createError('Name is required', 400);
  if (name.length > 80) throw createError('Name must be 80 characters or fewer', 400);
  if (!isHttpUrl(url)) throw createError('A valid HTTP or HTTPS URL is required', 400);

  const monitor = new Monitor({
    name,
    url,
    expectedStatus: body.expectedStatus === undefined ? 200 : validateExpectedStatus(body.expectedStatus),
  });
  await monitor.save();
  response.status(201).json(monitor);
}

async function updateMonitor(request, response) {
  const releaseOperation = acquireMonitorOperation(request.params.id);
  try {
    const monitor = await findMonitor(request.params.id);
    const body = request.body || {};
    const fields = ['name', 'url', 'expectedStatus'];
    const hasUpdates = fields.some((field) => Object.hasOwn(body, field));

    if (!hasUpdates) throw createError('Provide at least one monitor field to update', 400);

    if (Object.hasOwn(body, 'name')) {
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name) throw createError('Name is required', 400);
      if (name.length > 80) throw createError('Name must be 80 characters or fewer', 400);
      monitor.name = name;
    }

    if (Object.hasOwn(body, 'url')) {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!isHttpUrl(url)) throw createError('A valid HTTP or HTTPS URL is required', 400);
      monitor.url = url;
    }

    if (Object.hasOwn(body, 'expectedStatus')) {
      monitor.expectedStatus = validateExpectedStatus(body.expectedStatus);
    }

    await monitor.save();
    response.json(monitor);
  } finally {
    releaseOperation();
  }
}

async function runMonitorCheck(monitorId) {
  const releaseOperation = acquireMonitorOperation(monitorId);
  try {
    const monitor = await findMonitor(monitorId);
    const startedAt = performance.now();
    let statusCode = 0;
    let errorMessage = null;
    let isSuccess = false;
    let httpAgent;
    let httpsAgent;

    try {
      const target = new URL(monitor.url);
      const addresses = await resolvePublicAddresses(target.hostname);
      const lookup = createPinnedLookup(addresses);
      httpAgent = new http.Agent({ lookup });
      httpsAgent = new https.Agent({ lookup });

      const result = await axios.get(monitor.url, {
        timeout: 6000,
        validateStatus: () => true,
        maxRedirects: 0,
        proxy: false,
        httpAgent,
        httpsAgent,
      });

      statusCode = result.status;
      isSuccess = statusCode === monitor.expectedStatus;
      if (!isSuccess) {
        errorMessage = `Expected HTTP ${monitor.expectedStatus}, received HTTP ${statusCode}`;
      }
    } catch (error) {
      statusCode = Number.isInteger(error.response?.status) ? error.response.status : 0;
      errorMessage = getCheckFailureMessage(error);
    } finally {
      httpAgent?.destroy();
      httpsAgent?.destroy();
    }

    const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
    const checkedAt = new Date();
    const status = !isSuccess ? 'DOWN' : latencyMs > 1500 ? 'DEGRADED' : 'HEALTHY';
    const checkLog = await CheckLog.create({
      monitorId: monitor._id,
      statusCode,
      latencyMs,
      isSuccess,
      errorMessage,
      checkedAt,
    });

    monitor.status = status;
    monitor.lastLatencyMs = latencyMs;
    monitor.lastCheckedAt = checkedAt;
    await monitor.save();

    return { monitor, checkLog };
  } finally {
    releaseOperation();
  }
}

async function checkMonitor(request, response) {
  response.json(await runMonitorCheck(request.params.id));
}

async function checkAllMonitors(_request, response) {
  const monitors = await Monitor.find().sort({ createdAt: -1 });
  const results = new Array(monitors.length);
  let nextIndex = 0;

  async function checkNextMonitor() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= monitors.length) return;

      const monitor = monitors[index];
      const monitorId = String(monitor._id);
      try {
        const result = await runMonitorCheck(monitorId);
        results[index] = {
          monitorId,
          outcome: 'checked',
          status: result.monitor.status,
          checkLog: result.checkLog,
        };
      } catch (error) {
        if (isDatabaseError(error)) throw error;

        const statusCode = error.statusCode || 500;
        results[index] = {
          monitorId,
          outcome: statusCode === 409 ? 'skipped' : 'failed',
          error: {
            code: error.code || (statusCode === 409 ? 'CHECK_IN_PROGRESS' : 'CHECK_FAILED'),
            message: statusCode >= 500 ? 'This monitor could not be checked.' : error.message,
          },
        };
      }
    }
  }

  const workerCount = Math.min(checkAllConcurrency, monitors.length);
  await Promise.all(Array.from({ length: workerCount }, () => checkNextMonitor()));

  const checked = results.filter((result) => result.outcome === 'checked').length;
  const skipped = results.filter((result) => result.outcome === 'skipped').length;
  const failed = results.filter((result) => result.outcome === 'failed').length;
  response.json({ total: monitors.length, checked, skipped, failed, results });
}

async function getMonitorLogs(request, response) {
  const monitor = await findMonitor(request.params.id);
  const logs = await CheckLog.find({ monitorId: monitor._id })
    .sort({ checkedAt: -1, _id: -1 })
    .limit(20);
  response.json(logs);
}

async function deleteMonitor(request, response) {
  const releaseOperation = acquireMonitorOperation(request.params.id);
  try {
    const monitor = await findMonitor(request.params.id);
    await CheckLog.deleteMany({ monitorId: monitor._id });
    await monitor.deleteOne();
    response.status(204).end();
  } finally {
    releaseOperation();
  }
}

module.exports = {
  checkAllMonitors,
  checkMonitor,
  createMonitor,
  deleteMonitor,
  getMonitor,
  getMonitorLogs,
  getMonitors,
  updateMonitor,
};