const mongoose = require('mongoose');

mongoose.set('bufferCommands', false);

const cacheKey = Symbol.for('pulsecheck.mongoose.connection');
const cache = globalThis[cacheKey] || (globalThis[cacheKey] = { promise: null });

function connectionError(message, code, cause) {
  const error = new Error(message, { cause });
  error.name = 'DatabaseConnectionError';
  error.code = code;
  error.statusCode = 503;
  error.publicMessage = message;
  return error;
}

function waitForReconnection() {
  return new Promise((resolve, reject) => {
    const connection = mongoose.connection;
    const timeout = setTimeout(() => {
      cleanup();
      reject(connectionError(
        'Database reconnection timed out. Check MongoDB availability and Network Access.',
        'DATABASE_UNAVAILABLE',
      ));
    }, 8000);

    function cleanup() {
      clearTimeout(timeout);
      connection.off('connected', handleConnected);
      connection.off('error', handleError);
    }

    function handleConnected() {
      cleanup();
      resolve(mongoose);
    }

    function handleError(cause) {
      cleanup();
      reject(connectionError(
        'Database reconnection failed. Check MONGODB_URI, Atlas credentials, and Network Access.',
        'DATABASE_UNAVAILABLE',
        cause,
      ));
    }

    connection.once('connected', handleConnected);
    connection.once('error', handleError);
    if (connection.readyState === 1) handleConnected();
  });
}

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw connectionError(
      'Database is not configured. Set MONGODB_URI in the server environment.',
      'DATABASE_NOT_CONFIGURED',
    );
  }
  if (/<[^>]+>/.test(uri)) {
    throw connectionError(
      'MONGODB_URI still contains Atlas placeholders. Replace them with your cluster and database-user values.',
      'DATABASE_NOT_CONFIGURED',
    );
  }

  if (mongoose.connection.readyState === 1) return mongoose;
  if (cache.promise) return cache.promise;
  if (mongoose.connection.readyState === 2) return waitForReconnection();

  const connectionPromise = mongoose.connect(uri, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10,
  }).then(() => mongoose).catch((cause) => {
    throw connectionError(
      'Database connection failed. Check MONGODB_URI, Atlas credentials, and Network Access.',
      'DATABASE_UNAVAILABLE',
      cause,
    );
  });

  cache.promise = connectionPromise;
  try {
    return await connectionPromise;
  } finally {
    if (cache.promise === connectionPromise) cache.promise = null;
  }
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

module.exports = { connectToDatabase, isDatabaseConnected };