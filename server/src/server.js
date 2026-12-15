const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const mongoose = require('mongoose');
mongoose.set('bufferCommands', false);

const app = require('./app');

const port = process.env.PORT || 5000;
const serverSelectionTimeoutMS = 8000;

mongoose.connection.on('error', (error) => {
  console.error('MongoDB connection error:', error.message);
});

mongoose.connection.on('disconnected', () => {
  console.error('MongoDB disconnected. API requests may fail until the connection is restored.');
});

async function startServer() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  if (!mongoUri) {
    console.error('MONGODB_URI is missing. Set it in server/.env before starting the API.');
    process.exitCode = 1;
    return;
  }

  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS });
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
    console.error('Check MONGODB_URI, Atlas database credentials, and Network Access.');
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
    return;
  }

  console.log('Connected to MongoDB');
  app.listen(port, () => {
    console.log(`API server listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error('API startup failed:', error.message);
  process.exit(1);
});