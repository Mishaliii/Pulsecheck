function errorHandler(error, _request, response, _next) {
  if (error.type === 'entity.parse.failed') {
    return response.status(400).json({
      error: 'INVALID_JSON',
      message: 'Request body must contain valid JSON.',
    });
  }

  if (error.name === 'CastError') {
    return response.status(400).json({
      error: 'INVALID_IDENTIFIER',
      message: 'The supplied identifier is not valid.',
    });
  }

  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map(({ path, message }) => ({ path, message }));
    return response.status(400).json({ error: 'VALIDATION_ERROR', message: 'Validation failed.', errors });
  }

  if (error.statusCode === 503 || ['MongooseError', 'MongoNetworkError', 'MongoServerSelectionError', 'MongoNotConnectedError'].includes(error.name)) {
    console.error('Database request failed:', error.message);
    return response.status(503).json({
      error: error.code || 'DATABASE_UNAVAILABLE',
      message: error.publicMessage || 'Database is temporarily unavailable. Check MONGODB_URI and the database network connection.',
    });
  }

  const status = error.statusCode || error.status || 500;
  return response.status(status).json({
    error: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR',
    message: status >= 500 ? 'The request could not be completed.' : error.message,
  });
}

module.exports = errorHandler;