const { connectToDatabase } = require('../server/utils/database');
const { normalizeRequestUrl } = require('../server/utils/vercelRequest');
const app = require('../server/src/app');

module.exports = async function handler(request, response) {
  const rawUrl = request.url;
  const originalUrl = request.originalUrl;
  const xMatchedPath = request.headers?.['x-matched-path'] || null;
  const xInvokePath = request.headers?.['x-invoke-path'] || null;
  const normalizedUrl = normalizeRequestUrl(request);
  console.log(JSON.stringify({
    method: request.method,
    rawUrl,
    originalUrl,
    xMatchedPath,
    xInvokePath,
    query: request.query || null,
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
