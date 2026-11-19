const { Bot, session } = require('grammy');
const { conversations, createConversation } = require('@grammyjs/conversations');
const { BOT_TOKEN, BOT_ADMIN_IDS } = require('../config/env');
const { startHandler } = require('./handlers/start');
const { stopHandler, statusHandler, pauseHandler, resumeHandler, menuHandler } = require('./handlers/control');
const { newSessionConversation } = require('./conversations/newSession');
const logger = require('../utils/logger');

const bot = new Bot(BOT_TOKEN);

bot.use(async (ctx, next) => {
  const userId = ctx.from?.id;
  if (BOT_ADMIN_IDS.includes(userId)) return next();

  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery({ text: 'Botdan foydalanish uchun ruxsat yo‘q.', show_alert: true });
  } else if (ctx.chat) {
    const text = BOT_ADMIN_IDS.length
      ? '🔒 Bu bot faqat administratorlar uchun.'
      : `🔒 Administrator sozlanmagan. Telegram ID: ${userId}\nBu ID’ni .env faylidagi BOT_ADMIN_IDS ga yozib botni qayta ishga tushiring.`;
    await ctx.reply(text);
  }
});

bot.use(session({ initial: () => ({}) }));
bot.use(conversations());
bot.use(createConversation(newSessionConversation, 'newSessionConversation'));

bot.command('start', startHandler);
bot.command('status', statusHandler);
bot.command('stop', stopHandler);

bot.callbackQuery('new_session', async (ctx) => {
  await ctx.answerCallbackQuery();
  await ctx.conversation.enter('newSessionConversation');
});

bot.callbackQuery('stop_session', async (ctx) => {
  await ctx.answerCallbackQuery();
  await stopHandler(ctx);
});

bot.callbackQuery('status_session', async (ctx) => {
  await ctx.answerCallbackQuery();
  await statusHandler(ctx);
});

bot.callbackQuery('pause_session', async (ctx) => {
  await ctx.answerCallbackQuery();
  await pauseHandler(ctx);
});

bot.callbackQuery('resume_session', async (ctx) => {
  await ctx.answerCallbackQuery();
  await resumeHandler(ctx);
});

bot.hears('🏠 Bosh menu', menuHandler);

bot.catch((err) => {
  logger.error('Bot xatosi:', err.error || err);
});

module.exports = bot;
