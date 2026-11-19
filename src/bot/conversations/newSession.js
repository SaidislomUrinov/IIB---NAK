const { isValidUrl, isPositiveInteger } = require('../../utils/validators');
const { confirmMenu, controlMenuRunning, cancelInputMenu, bottomMenu } = require('../keyboards');
const sessionService = require('../../services/sessionService');
const statsService = require('../../services/statsService');
const visitRunner = require('../../services/visitRunner');
const telegramApi = require('../telegramApi');

function toConversationSession(doc) {
  const value = doc.toObject();
  // Conversations replay external calls. Keep MongoDB ObjectIds out of their
  // serialized state; replayed values must remain plain strings.
  value._id = doc._id.toHexString();
  return value;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

async function askText(conversation, ctx, prompt) {
  await ctx.reply(prompt, { reply_markup: cancelInputMenu });
  const response = await conversation.waitFor(['message:text', 'callback_query:data']);
  if (response.callbackQuery?.data === 'cancel_new_session_step') {
    await response.answerCallbackQuery();
    await response.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } });
    await response.reply('❌ Yangi test yaratish bekor qilindi. Kiritilgan qadamlar tozalandi.', {
      reply_markup: bottomMenu,
    });
    return null;
  }
  return response;
}

async function newSessionConversation(conversation, ctx) {
  let urlMsg = await askText(conversation, ctx, '🧪 Sayt URL manzilini yuboring.');
  if (!urlMsg) return;
  while (!isValidUrl(urlMsg.message.text.trim())) {
    await urlMsg.reply('❌ Noto‘g‘ri URL. `http://` yoki `https://` bilan boshlanadigan manzil yuboring.');
    urlMsg = await askText(conversation, ctx, 'Saytning to‘g‘ri URL manzilini kiriting.');
    if (!urlMsg) return;
  }
  const url = urlMsg.message.text.trim();

  let countMsg = await askText(conversation, ctx, '🔢 Nechta muvaffaqiyatli kirish kerak? (1–40 ta)');
  if (!countMsg) return;
  while (!isPositiveInteger(countMsg.message.text) || Number(countMsg.message.text) > 40) {
    await countMsg.reply('❌ 1 dan 40 tagacha bo‘lgan butun son kiriting:');
    countMsg = await askText(conversation, ctx, 'Muvaffaqiyatli kirishlar sonini kiriting (1–40).');
    if (!countMsg) return;
  }
  const visitCount = Number(countMsg.message.text);

  let intervalMsg = await askText(conversation, ctx, '⏱ Har bir kirish urinishining oralig‘i necha daqiqa bo‘lsin? (musbat butun son)');
  if (!intervalMsg) return;
  while (!isPositiveInteger(intervalMsg.message.text)) {
    await intervalMsg.reply('❌ Musbat butun son kiriting (daqiqalarda):');
    intervalMsg = await askText(conversation, ctx, 'Urinishlar orasidagi daqiqalar sonini kiriting.');
    if (!intervalMsg) return;
  }
  const intervalMinutes = Number(intervalMsg.message.text);

  await ctx.reply(
    ['📋 <b>Test sozlamalari</b>', `🔗 Manzil: ${escapeHtml(url)}`, `✅ Muvaffaqiyatli kirish maqsadi: ${visitCount}`, `⏱ Urinishlar oralig‘i: ${intervalMinutes} daqiqa`, '', 'Xato urinishlar muvaffaqiyatli kirishlar soniga qo‘shilmaydi; maqsadga yetguncha qayta uriniladi.'].join('\n'),
    { reply_markup: confirmMenu, parse_mode: 'HTML' },
  );

  const confirmation = await conversation.waitForCallbackQuery(['confirm_session', 'cancel_session']);
  await confirmation.answerCallbackQuery();

  if (confirmation.callbackQuery.data === 'cancel_session') {
    await confirmation.editMessageText('❌ Yangi test bekor qilindi.', {
      reply_markup: { inline_keyboard: [] },
    });
    await confirmation.reply('Bosh menyuga qaytishingiz mumkin.', { reply_markup: bottomMenu });
    return;
  }

  const activeSessionId = await conversation.external(() => sessionService.getActiveSessionId());
  if (activeSessionId) {
    await confirmation.editMessageText('⚠️ Hozirda boshqa test ishlamoqda. Avval uni to\'xtating (/stop).');
    return;
  }

  let session = await conversation.external(async () => {
    const doc = await sessionService.createSession({ chatId: ctx.chat.id, url, visitCount, intervalMinutes });
    return toConversationSession(doc);
  });

  const lockAcquired = await conversation.external(() => sessionService.acquireLock(session._id));
  if (!lockAcquired) {
    await conversation.external(() => sessionService.markSessionFailed(session._id, 'Boshqa sessiya faol edi.'));
    await confirmation.editMessageText('⚠️ Hozirda boshqa test ishlamoqda. Avval uni to\'xtating (/stop).');
    return;
  }

  try {
    session.status = 'running';
    const statusMessage = await confirmation.editMessageText(statsService.formatProgress(session), {
      reply_markup: controlMenuRunning,
    });

    session.statusMessageId = statusMessage.message_id;
    session = await conversation.external(async () => {
      const doc = await sessionService.setStatusMessageId(session._id, statusMessage.message_id);
      doc.status = 'running';
      await doc.save();
      return toConversationSession(doc);
    });

    await conversation.external(() => {
      visitRunner.runSession(session._id, telegramApi).catch((err) => {
        require('../../utils/logger').error('visitRunner ishga tushirishda xato:', err);
      });
    });
    await confirmation.reply('Pastki menyu tayyor. Istalgan payt “🏠 Bosh menu” tugmasini bosing.', {
      reply_markup: bottomMenu,
    });
  } catch (err) {
    try {
      await conversation.external(async () => {
        await sessionService.markSessionFailed(session._id, err.message);
        await sessionService.releaseLock(session._id);
      });
    } catch (cleanupError) {
      require('../../utils/logger').error('Sessiyani tozalashda xato:', cleanupError);
    }
    throw err;
  }
}

module.exports = { newSessionConversation };
