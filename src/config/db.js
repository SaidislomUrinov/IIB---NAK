const mongoose = require('mongoose');
const { MONGO_URI } = require('./env');
const logger = require('../utils/logger');

async function connectDb() {
  await mongoose.connect(MONGO_URI);
  logger.info('MongoDB ulandi');
}

module.exports = { connectDb };
