const assert = require('node:assert/strict');
const http = require('node:http');

process.env.MONGODB_URI = 'mongodb://vercel-routing-test.invalid/pulsecheck';

const mongoose = require('mongoose');

const databaseModulePath = require.resolve('../utils/database');
require.cache[databaseModulePath] = {
  id: databaseModulePath,
  filename: databaseModulePath,
  loaded: true,
  exports: {
    connectToDatabase: async () => {},
    isDatabaseConnected: () => true,
  },
};

const axios = require('axios');
const CheckLog = require('../models/CheckLog');
const Monitor = require('../models/Monitor');
const handler = require('../../api/index.js');
const { normalizeRequestUrl } = require('../utils/vercelRequest');

function verifyNormalizer() {
  const id = '0123456789abcdef01234567';
  const fullPath = { url: `/api/monitors/${id}/logs` };
  assert.equal(normalizeRequestUrl(fullPath), `/api/monitors/${id}/logs`);

  const strippedPath = { url: `/monitors/${id}/check` };
  assert.equal(normalizeRequestUrl(strippedPath), `/api/monitors/${id}/check`);

  const queryPath = { url: `/?path=monitors%2F${id}%2Flogs&limit=20` };
  assert.equal(normalizeRequestUrl(queryPath), `/api/monitors/${id}/logs?limit=20`);

  const routeParameter = {
    url: '/api/[...path]',
    query: { path: ['monitors', id, 'logs'], cursor: 'next' },
  };
  assert.equal(normalizeRequestUrl(routeParameter), `/api/monitors/${id}/logs`);

  const matchedPath = {
    url: '/api/index.js',
    headers: { 'x-matched-path': `/api/monitors/${id}/logs` },
  };
  assert.equal(normalizeRequestUrl(matchedPath), `/api/monitors/${id}/logs`);

  const routeMatches = {
    url: '/api/index.js',
    headers: {
      'x-now-route-matches': `1=api&2=monitors&3=${id}&4=check`,
    },
  };
  assert.equal(normalizeRequestUrl(routeMatches), `/api/monitors/${id}/check`);

  const invokePath = {
    url: '/api/index.js?path=monitors%2F' + id + '%2Flogs',
    query: { path: `monitors/${id}/logs` },
    originalUrl: '/api/index.js',
    headers: { 'x-invoke-path': `/api/monitors/${id}/logs` },
  };
  assert.equal(normalizeRequestUrl(invokePath), `/api/monitors/${id}/logs`);

  const originalUrl = {
    url: '/api/index.js',
    originalUrl: `/api/monitors/${id}/logs?limit=20`,
  };
  assert.equal(normalizeRequestUrl(originalUrl), `/api/monitors/${id}/logs?limit=20`);

  const checkAllFull = { url: '/api/monitors/check-all', method: 'POST' };
  assert.equal(normalizeRequestUrl(checkAllFull), '/api/monitors/check-all');

  const checkAllMatched = {
    url: '/api/index.js',
    method: 'POST',
    originalUrl: '/api/index.js',
    headers: { 'x-matched-path': '/api/monitors/check-all' },
  };
  assert.equal(normalizeRequestUrl(checkAllMatched), '/api/monitors/check-all');
}

async function main() {
  verifyNormalizer();

  const monitorId = new mongoose.Types.ObjectId();
  const monitor = {
    _id: monitorId,
    name: 'Vercel route test',
    url: 'http://8.8.8.8/health',
    expectedStatus: 200,
    status: 'PENDING',
    lastLatencyMs: null,
    lastCheckedAt: null,
    save: async function save() { return this; },
    deleteOne: async function deleteOne() { return this; },
  };

  const originalMethods = {
    find: Monitor.find,
    findById: Monitor.findById,
    logCreate: CheckLog.create,
    logFind: CheckLog.find,
    deleteMany: CheckLog.deleteMany,
    axiosGet: axios.get,
  };

  Monitor.find = () => ({ sort: async () => [monitor] });
  Monitor.findById = async () => monitor;
  CheckLog.create = async (entry) => ({ ...entry, _id: new mongoose.Types.ObjectId() });
  CheckLog.find = () => ({
    sort() { return this; },
    limit: async () => [],
  });
  CheckLog.deleteMany = async () => ({ deletedCount: 0 });
  axios.get = async () => ({ status: 200 });

  const server = http.createServer((request, response) => {
    const incomingUrl = new URL(request.url, 'http://localhost');
    const shape = incomingUrl.searchParams.get('__shape');
    incomingUrl.searchParams.delete('__shape');

    if (shape === 'stripped') {
      request.url = `${incomingUrl.pathname.replace(/^\/api(?=\/|$)/, '')}${incomingUrl.search}`;
    } else if (shape === 'query') {
      const path = incomingUrl.pathname.replace(/^\/api\/?/, '');
      request.url = `/?path=${encodeURIComponent(path)}`;
      if (incomingUrl.search) request.url += `&${incomingUrl.search.slice(1)}`;
    } else if (shape === 'matched') {
      request.url = '/api/index.js';
      request.headers['x-matched-path'] = incomingUrl.pathname;
    } else if (shape === 'route-matches') {
      const segments = incomingUrl.pathname.replace(/^\/api\//, '').split('/');
      request.url = '/api/index.js';
      request.headers['x-now-route-matches'] = segments
        .map((segment, index) => `${index + 1}=${encodeURIComponent(segment)}`)
        .join('&');
    } else {
      request.url = `${incomingUrl.pathname}${incomingUrl.search}`;
    }

    handler(request, response);
  });

  try {
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    const cases = [
      ['POST', '/api/monitors/check-all', 200],
      ['GET', `/api/monitors/${monitorId}/logs?__shape=query`, 200],
      ['GET', `/api/monitors/${monitorId}/logs?__shape=matched`, 200],
      ['POST', `/api/monitors/${monitorId}/check?__shape=stripped`, 200],
      ['POST', `/api/monitors/${monitorId}/check?__shape=route-matches`, 200],
      ['POST', '/api/monitors/check-all?__shape=query', 200],
      ['PUT', `/api/monitors/${monitorId}?__shape=stripped`, 200],
      ['DELETE', `/api/monitors/${monitorId}?__shape=query`, 204],
      ['GET', `/api/monitors/${monitorId}`, 200],
    ];

    for (const [method, path, expectedStatus] of cases) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: method === 'PUT' ? { 'Content-Type': 'application/json' } : undefined,
        body: method === 'PUT' ? JSON.stringify({ name: 'Updated route test' }) : undefined,
      });
      assert.equal(response.status, expectedStatus, `${method} ${path}`);
    }

    console.log('Vercel path normalization passed for full, stripped, query-param, and route-param forms.');
    console.log('Nested logs, check, check-all, update, delete, and get routes all resolved through the serverless handler.');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    Object.assign(Monitor, { find: originalMethods.find, findById: originalMethods.findById });
    Object.assign(CheckLog, {
      create: originalMethods.logCreate,
      find: originalMethods.logFind,
      deleteMany: originalMethods.deleteMany,
    });
    axios.get = originalMethods.axiosGet;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});