const express = require('express');
const mongoose = require('mongoose');
const { PORT } = require('./config/env');
const redis = require('./config/redis');
const { connectDb } = require('./config/db');
const logger = require('./utils/logger');
const bot = require('./bot/bot');
const telegramApi = require('./bot/telegramApi');
const sessionService = require('./services/sessionService');
const visitRunner = require('./services/visitRunner');

const RECOVERY_RETRY_MS = 2000;

async function recoverSessions(unnotified, sessions) {
  for (const session of unnotified) {
    await visitRunner.notifyFinished(telegramApi, session);
  }

  for (const session of sessions) {
    let claimed = false;
    while (!claimed) {
      claimed = await sessionService.claimRecoveryLock(session._id);
      if (!claimed) await new Promise((resolve) => setTimeout(resolve, RECOVERY_RETRY_MS));
    }

    logger.info(`Sessiya qayta davom ettirilmoqda: ${session._id}`);
    await visitRunner.runSession(session._id, telegramApi);
  }
}

async function main() {
  await connectDb();

  const app = express();
  app.get('/health', async (req, res) => {
    const redisOk = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 1500);
      redis.ping().then((reply) => {
        clearTimeout(timer);
        resolve(reply === 'PONG');
      }).catch(() => {
        clearTimeout(timer);
        resolve(false);
      });
    });
    const mongoOk = mongoose.connection.readyState === 1;
    const healthy = mongoOk && redisOk;
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      services: { mongo: mongoOk ? 'ok' : 'unavailable', redis: redisOk ? 'ok' : 'unavailable' },
    });
  });
  app.listen(PORT, () => logger.info(`HTTP server ${PORT}-portda ishlamoqda`));

  const [unnotified, recoverable] = await Promise.all([
    sessionService.getUnnotifiedFinishedSessions(),
    sessionService.getRecoverableSessions(),
  ]);
  recoverSessions(unnotified, recoverable).catch((err) => logger.error('Sessiyalarni tiklashda xato:', err));
  await bot.start();
}

main().catch((err) => {
  logger.error('Ishga tushirishda xato:', err);
  process.exit(1);
});
