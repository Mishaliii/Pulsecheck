const { connectToDatabase } = require('../server/utils/database');
const { normalizeRequestUrl } = require('../server/utils/vercelRequest');
const app = require('../server/src/app');

module.exports = async function handler(request, response) {
  normalizeRequestUrl(request);

  try {
    await connectToDatabase();
    return app(request, response);
  } catch (error) {
    const status = error.statusCode || 503;
    return response.status(status).json({
      error: error.code || 'DATABASE_UNAVAILABLE',
      message: error.publicMessage || 'Database is temporarily unavailable.',
    });
  }
};