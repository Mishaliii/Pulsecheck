const { isDatabaseConnected } = require('../../utils/database');

function requireDatabase(_request, response, next) {
  if (!isDatabaseConnected()) {
    return response.status(503).json({
      error: 'DATABASE_UNAVAILABLE',
      message: 'Database is disconnected. Check MONGODB_URI and the database network connection.',
    });
  }

  return next();
}

module.exports = requireDatabase;