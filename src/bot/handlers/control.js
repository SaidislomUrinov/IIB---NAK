const sessionService = require('../../services/sessionService');
const statsService = require('../../services/statsService');
const { mainMenu, controlMenuRunning, controlMenuPaused } = require('../keyboards');

async function stopHandler(ctx) {
  const activeSessionId = await sessionService.getActiveSessionId();
  if (!activeSessionId) {
    await ctx.reply('ℹ️ Hozirda aktiv test yo‘q.', { reply_markup: mainMenu });
    return;
  }
  await sessionService.requestStop(activeSessionId);
  await ctx.reply('🛑 To‘xtatish so‘rovi yuborildi. Joriy tashrif tugashi bilan jarayon to‘xtaydi.');
}

async function statusHandler(ctx) {
  const activeSessionId = await sessionService.getActiveSessionId();
  if (!activeSessionId) {
    await ctx.reply('ℹ️ Hozirda aktiv test yo‘q.', { reply_markup: mainMenu });
    return;
  }
  const session = await sessionService.getSessionById(activeSessionId);
  if (!session) {
    await ctx.reply('ℹ️ Sessiya topilmadi.', { reply_markup: mainMenu });
    return;
  }
  await ctx.reply(statsService.formatProgress(session), {
    reply_markup: session.pauseRequested ? controlMenuPaused : controlMenuRunning,
  });
}

async function pauseHandler(ctx) {
  const activeSessionId = await sessionService.getActiveSessionId();
  if (!activeSessionId) return ctx.reply('ℹ️ Hozirda aktiv test yo‘q.');
  await sessionService.requestPause(activeSessionId);
  const session = await sessionService.getSessionById(activeSessionId);
  if (session?.statusMessageId) {
    session.pauseRequested = true;
    await ctx.api.editMessageText(session.chatId, session.statusMessageId, statsService.formatProgress(session), {
      reply_markup: controlMenuPaused,
    }).catch(() => {});
  }
  await ctx.reply('⏸ Pauza so‘rovi qabul qilindi. Joriy sahifa tekshiruvi tugagach test pauzaga o‘tadi.', {
    reply_markup: controlMenuPaused,
  });
}

async function resumeHandler(ctx) {
  const activeSessionId = await sessionService.getActiveSessionId();
  if (!activeSessionId) return ctx.reply('ℹ️ Hozirda davom ettiriladigan test yo‘q.');
  await sessionService.resumeSession(activeSessionId);
  const session = await sessionService.getSessionById(activeSessionId);
  if (session?.statusMessageId) {
    session.pauseRequested = false;
    await ctx.api.editMessageText(session.chatId, session.statusMessageId, statsService.formatProgress(session), {
      reply_markup: controlMenuRunning,
    }).catch(() => {});
  }
  await ctx.reply('▶️ Test davom etmoqda.', { reply_markup: controlMenuRunning });
}

async function menuHandler(ctx) {
  await ctx.reply('Bosh menyu. Kerakli bo‘limni tanlang:', { reply_markup: mainMenu });
}

module.exports = { stopHandler, statusHandler, pauseHandler, resumeHandler, menuHandler };
