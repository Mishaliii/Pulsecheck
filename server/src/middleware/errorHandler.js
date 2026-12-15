function errorHandler(error, _request, response, _next) {
  if (error.name === 'CastError') {
    return response.status(400).json({ message: 'Invalid identifier' });
  }

  if (error.name === 'ValidationError') {
    const errors = Object.values(error.errors).map(({ path, message }) => ({ path, message }));
    return response.status(400).json({ message: 'Validation failed', errors });
  }

  if (error.name === 'MongooseError' || error.name === 'MongoNetworkError' || error.name === 'MongoServerSelectionError') {
    console.error('Database request failed:', error.message);
    return response.status(503).json({ message: 'Database is temporarily unavailable' });
  }

  const status = error.statusCode || error.status || 500;
  const message = status >= 500 ? 'Internal server error' : error.message;
  return response.status(status).json({ message });
}

module.exports = errorHandler;