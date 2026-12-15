const cors = require('cors');
const express = require('express');
const errorHandler = require('./middleware/errorHandler');
const healthRoutes = require('./routes/healthRoutes');
const monitorRoutes = require('../routes/monitorRoutes');
const requireDatabase = require('./middleware/requireDatabase');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json());
app.use('/api', requireDatabase);
app.use('/api/health', healthRoutes);
app.use('/api/monitors', monitorRoutes);
app.use((request, response) => {
	response.status(404).json({
		error: 'NOT_FOUND',
		message: `Route ${request.method} ${request.path} was not found.`,
	});
});
app.use(errorHandler);

module.exports = app;