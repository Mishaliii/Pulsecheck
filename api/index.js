const { connectToDatabase } = require('../server/utils/database');
const { normalizeRequestUrl } = require('../server/utils/vercelRequest');
const app = require('../server/src/app');

module.exports = async function handler(request, response) {
  const rawUrl = request.url;
  const normalizedUrl = normalizeRequestUrl(request);
  console.log(JSON.stringify({
    method: request.method,
    rawUrl,
    normalizedUrl,
  }));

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
