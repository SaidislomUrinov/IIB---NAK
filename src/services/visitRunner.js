const { chromium, devices } = require('playwright');
const { InputFile } = require('grammy');
const { BROWSER_CHANNEL } = require('../config/env');
const logger = require('../utils/logger');
const sessionService = require('./sessionService');
const statsService = require('./statsService');
const VisitLog = require('../models/VisitLog');
const { controlMenuRunning, controlMenuPaused } = require('../bot/keyboards');

const LOCK_RENEW_EVERY_MS = 30_000;
const STEP_WAIT_MS = 2_000;
const VISITS_PER_BATCH = 4;
const BATCH_PAUSE_MS = 10 * 60 * 1000;
const MOBILE_DEVICE_NAMES = [
  'Galaxy A55', 'Galaxy S24', 'Galaxy S8', 'Galaxy Z Flip 6', 'Galaxy Z Fold 6',
  'Moto G4', 'Nexus 5X', 'Pixel 4', 'Pixel 5', 'Pixel 6', 'Pixel 7',
  'Pixel 8', 'Pixel 9', 'Pixel 10',
];
const MOBILE_DEVICES = MOBILE_DEVICE_NAMES
  .filter((name) => devices[name]?.defaultBrowserType === 'chromium')
  .map((name) => ({ name, profile: devices[name] }));

function chooseMobileDevice(previousName) {
  const candidates = MOBILE_DEVICES.filter(({ name }) => name !== previousName);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

async function waitForVisitSlot(targetTime, sessionId, lockState) {
  while (true) {
    if (lockState.lost || await sessionService.isStopRequested(sessionId)) return false;
    const paused = await sessionService.isPauseRequested(sessionId);
    const remainingMs = targetTime - Date.now();
    if (!paused && remainingMs <= 0) return true;
    await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(remainingMs, 0), 1000) || 1000));
  }
}

async function updateProgressMessage(api, session) {
  if (!session.statusMessageId) return;
  try {
    session.pauseRequested = await sessionService.isPauseRequested(session._id);
    await api.editMessageText(
      session.chatId,
      session.statusMessageId,
      statsService.formatProgress(session),
      { reply_markup: session.pauseRequested ? controlMenuPaused : controlMenuRunning },
    );
  } catch (err) {
    logger.warn('Progress xabarini yangilab bo\'lmadi:', err.message);
  }
}

async function notifyFinished(api, session) {
  await updateProgressMessage(api, session);
  if (session.completionNotifiedAt) return;

  const title = {
    completed: '✅ Test yakunlandi',
    stopped: '🛑 Test to‘xtatildi',
    failed: '⚠️ Test xato bilan yakunlandi',
  }[session.status] || 'Test yakunlandi';

  try {
    await api.sendMessage(
      session.chatId,
      [
        title,
        `✅ Muvaffaqiyatli: ${session.completedVisits}/${session.visitCount}`,
        `⚠️ Xatolar: ${session.failedVisits}`,
        `🔗 ${session.url}`,
      ].join('\n'),
    );
    await sessionService.markNotificationSent(session._id);
    session.completionNotifiedAt = new Date();
    session.completionNotificationPending = false;
  } catch (err) {
    logger.warn('Yakuniy Telegram xabarini yuborib bo\'lmadi:', err.message);
  }
}

async function ensureStatusMessage(api, session) {
  if (session.statusMessageId) return;
  try {
    const message = await api.sendMessage(
      session.chatId,
      `🔄 Bot qayta ishga tushdi. Sessiya ${session.completedVisits + session.failedVisits + 1}-so‘rovdan davom etadi.`,
    );
    session.statusMessageId = message.message_id;
    await session.save();
  } catch (err) {
    logger.warn('Qayta tiklash xabarini yuborib bo\'lmadi:', err.message);
  }
}

async function getVisibleAnchors(page) {
  const anchors = page.locator('a[href]');
  const count = await anchors.count();
  const visible = [];

  for (let index = 0; index < count; index += 1) {
    const anchor = anchors.nth(index);
    if (!await anchor.isVisible().catch(() => false)) continue;
    const href = await anchor.getAttribute('href').catch(() => null);
    if (!href) continue;
    visible.push({ index, href });
  }

  return visible;
}

async function clickChoice(page, choice) {
  let popupPage = null;
  page.once('popup', (popup) => { popupPage = popup; });
  await page.locator('a[href]').nth(choice.index).click({ timeout: 5000 });
  return popupPage;
}

async function runVisit(session, visitNumber, api) {
  const previousLog = await VisitLog.findOne({ sessionId: session._id })
    .sort({ updatedAt: -1 }).select('deviceName').lean();
  const mobileDevice = chooseMobileDevice(previousLog?.deviceName);
  const log = await VisitLog.findOneAndUpdate(
    { sessionId: session._id, visitNumber },
    {
      $set: {
        status: 'running',
        error: undefined,
        durationMs: undefined,
        deviceName: mobileDevice.name,
      },
      $inc: { attempts: 1 },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const requestStartedAt = Date.now();
  let browser;
  let context;
  let outcome = 'success';
  let errorMessage;

  try {
    logger.info(`Tashrif #${visitNumber}: ${mobileDevice.name} profili ishlatiladi`);
    browser = await chromium.launch({
      headless: true,
      ...(BROWSER_CHANNEL === 'chromium' ? {} : { channel: BROWSER_CHANNEL }),
    });
    const userAgent = mobileDevice.profile.userAgent.replace(
      /Chrome\/[^ ]+/,
      `Chrome/${browser.version()}`,
    );
    context = await browser.newContext({ ...mobileDevice.profile, userAgent });
    // Make sure a visit never reuses consent/referral state from the browser context.
    await context.clearCookies();
    const page = await context.newPage();
    // Some referral pages keep analytics/long-poll requests open, so networkidle
    // can prevent the page from reaching the screenshot step. DOM readiness plus
    // the configured render delay is more reliable for client-rendered prompts.
    await page.goto(session.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(STEP_WAIT_MS);
    const firstScreenshot = await page.screenshot({ type: 'jpeg', quality: 70 });
    try {
      await api.sendPhoto(
        session.chatId,
        new InputFile(firstScreenshot, `visit-${visitNumber}-1-before.jpg`),
        { caption: `📸 Tashrif #${visitNumber} — Tanlovdan oldin` },
      );
    } catch (err) {
      logger.warn(`Tashrif #${visitNumber} birinchi rasmini yuborib bo‘lmadi:`, err.message);
    }

    const choices = await getVisibleAnchors(page);

    let resultPage = page;
    let waitedAfterFinalChoice = false;
    if (choices.length >= 2) {
      // The third visible option must never be clicked. Pick randomly from the
      // first two choices, including when the page exposes more than three.
      const choice = choices[Math.floor(Math.random() * 2)];
      try {
        const popup = await clickChoice(page, choice);
        if (popup) resultPage = popup;
        await new Promise((resolve) => setTimeout(resolve, STEP_WAIT_MS));
        waitedAfterFinalChoice = true;

        const repeatedChoices = await getVisibleAnchors(resultPage);
        if (repeatedChoices.length >= 2) {
          const repeatedChoice = repeatedChoices[Math.floor(Math.random() * 2)];
          waitedAfterFinalChoice = false;
          const repeatedPopup = await clickChoice(resultPage, repeatedChoice);
          if (repeatedPopup) resultPage = repeatedPopup;
          await new Promise((resolve) => setTimeout(resolve, STEP_WAIT_MS));
          waitedAfterFinalChoice = true;
        } else {
        }
      } catch (err) {
        logger.warn(`Tashrif #${visitNumber} tanlovini bosib bo‘lmadi:`, err.message);
      }
    }

    if (!waitedAfterFinalChoice) {
      await new Promise((resolve) => setTimeout(resolve, STEP_WAIT_MS));
    }
    const afterClickPage = resultPage.isClosed() ? page : resultPage;
    try {
      const secondScreenshot = await afterClickPage.screenshot({ type: 'jpeg', quality: 70 });
      await api.sendPhoto(
        session.chatId,
        new InputFile(secondScreenshot, `visit-${visitNumber}-2-after-choice.jpg`),
        { caption: `📸 Tashrif #${visitNumber} — Tanlovdan keyin` },
      );
    } catch (err) {
      logger.warn(`Tashrif #${visitNumber} ikkinchi rasmini yuborib bo‘lmadi:`, err.message);
    }
  } catch (err) {
    outcome = 'failed';
    errorMessage = err.message;
    logger.warn(`Tashrif #${visitNumber} xato:`, err.message);
  } finally {
    // Each visit gets a fresh context. Clear Chromium's in-memory and disk
    // cache explicitly before closing it so the next visit starts clean.
    if (context) {
      const page = context.pages()[0];
      if (page) {
        let cacheSession;
        try {
          cacheSession = await context.newCDPSession(page);
          await cacheSession.send('Network.clearBrowserCache');
        } catch (err) {
          logger.warn(`Tashrif #${visitNumber} browser keshini tozalab bo'lmadi:`, err.message);
        } finally {
          if (cacheSession) await cacheSession.detach().catch(() => {});
        }
      }
    }
    if (context) await context.close().catch((err) => logger.warn('Browser context yopilmadi:', err.message));
    if (browser) await browser.close().catch((err) => logger.warn('Browser yopilmadi:', err.message));
  }

  await VisitLog.updateOne(
    { _id: log._id },
    {
      $set: {
        status: outcome,
        durationMs: Date.now() - requestStartedAt,
        ...(errorMessage ? { error: errorMessage } : { error: null }),
      },
    },
  );
}

async function runSession(sessionId, api) {
  let session;
  let heartbeat;
  const lockState = { lost: false };

  try {
    session = await sessionService.getSessionById(sessionId);
    if (!session) {
      logger.warn('Sessiya topilmadi:', String(sessionId));
      return;
    }

    heartbeat = setInterval(async () => {
      try {
        if (!await sessionService.renewLock(session._id)) {
          lockState.lost = true;
          logger.error('Sessiya locki yo‘qoldi:', String(session._id));
        }
      } catch (err) {
        lockState.lost = true;
        logger.error('Sessiya lockini yangilab bo‘lmadi:', err.message);
      }
    }, LOCK_RENEW_EVERY_MS);
    heartbeat.unref?.();

    session.status = 'running';
    session.finishedAt = undefined;
    await sessionService.syncVisitCounts(session);
    await ensureStatusMessage(api, session);

    const intervalMs = (session.intervalMinutes || session.durationMinutes || 1) * 60 * 1000;
    let nextAttemptAt = Date.now();

    while (session.completedVisits < session.visitCount) {
      if (lockState.lost || await sessionService.isStopRequested(session._id)) {
        session.status = 'stopped';
        break;
      }

      const lastAttempt = await VisitLog.findOne({ sessionId: session._id })
        .sort({ visitNumber: -1 }).lean();
      const retryInterruptedAttempt = lastAttempt?.status === 'running';
      const visitNumber = retryInterruptedAttempt ? lastAttempt.visitNumber : (lastAttempt?.visitNumber || 0) + 1;
      const slotAvailable = await waitForVisitSlot(retryInterruptedAttempt ? Date.now() : nextAttemptAt, session._id, lockState);
      if (!slotAvailable) {
        if (!lockState.lost) session.status = 'stopped';
        break;
      }

      await runVisit(session, visitNumber, api);
      await sessionService.syncVisitCounts(session);
      const batchPauseMs = visitNumber % VISITS_PER_BATCH === 0
        && session.completedVisits < session.visitCount
        ? BATCH_PAUSE_MS
        : 0;
      nextAttemptAt = Date.now() + (batchPauseMs || intervalMs);
      await updateProgressMessage(api, session);
    }

    if (!lockState.lost && session.status === 'running') {
      const unfinished = await VisitLog.countDocuments({
        sessionId: session._id,
        status: { $in: ['running'] },
      });
      session.status = unfinished === 0 && session.completedVisits >= session.visitCount ? 'completed' : 'failed';
    }
  } catch (err) {
    logger.error('visitRunner xato:', err);
    if (session && !lockState.lost) {
      session.status = 'failed';
      session.failureReason = err.message;
    }
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    if (!session) {
      try { await sessionService.releaseLock(sessionId); } catch (err) {
        logger.warn('Sessiya lockini tozalab bo\'lmadi:', err.message);
      }
      return;
    }

    // If the lease was lost, leave the durable running state for the new owner.
    if (lockState.lost) return;

    try {
      session.finishedAt = new Date();
      session.completionNotificationPending = ['completed', 'stopped', 'failed'].includes(session.status);
      await session.save();
      try {
        await sessionService.clearStopSignal(session._id);
      } catch (err) {
        logger.warn('Stop signalini tozalab bo\'lmadi:', err.message);
      }
      try {
        await sessionService.releaseLock(session._id);
      } catch (err) {
        logger.warn('Sessiya lockini bo\'shatib bo\'lmadi:', err.message);
      }
      if (session.completionNotificationPending) {
        await notifyFinished(api, session);
      }
    } catch (err) {
      logger.error('Sessiyani yakunlashda xato:', err);
    }
  }
}

module.exports = { runSession, notifyFinished };
