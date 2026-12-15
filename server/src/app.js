const cors = require('cors');
const express = require('express');
const errorHandler = require('./middleware/errorHandler');
const healthRoutes = require('./routes/healthRoutes');
const monitorRoutes = require('../routes/monitorRoutes');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());
app.use('/api/health', healthRoutes);
app.use('/api/monitors', monitorRoutes);
app.use(errorHandler);

module.exports = app;