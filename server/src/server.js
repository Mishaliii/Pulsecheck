const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectToDatabase } = require('../utils/database');
const app = require('./app');

const port = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectToDatabase();
  } catch (error) {
    console.error(error.message);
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