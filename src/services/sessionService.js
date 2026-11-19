const mongoose = require('mongoose');
const redis = require('../config/redis');
const TestSession = require('../models/TestSession');
const VisitLog = require('../models/VisitLog');

const ACTIVE_SESSION_KEY = 'active_session';
const LOCK_TTL_SECONDS = 120;

function normalizeSessionId(sessionId) {
  const value = typeof sessionId === 'string'
    ? sessionId
    : sessionId && typeof sessionId.toHexString === 'function'
      ? sessionId.toHexString()
      : null;

  if (!value || !mongoose.isValidObjectId(value)) {
    throw new TypeError('Sessiya ID 24 belgili MongoDB ObjectId bo\'lishi kerak.');
  }
  return value;
}

async function getActiveSessionId() {
  const sessionId = await redis.get(ACTIVE_SESSION_KEY);
  if (!sessionId) return null;

  if (!mongoose.isValidObjectId(sessionId)) {
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      ACTIVE_SESSION_KEY,
      sessionId,
    );
    return null;
  }

  const session = await TestSession.findById(sessionId).select('status').lean();
  if (!session || !['queued', 'running'].includes(session.status)) {
    await releaseLock(sessionId);
    return null;
  }
  return sessionId;
}

async function acquireLock(sessionId) {
  const result = await redis.set(
    ACTIVE_SESSION_KEY,
    normalizeSessionId(sessionId),
    'EX',
    LOCK_TTL_SECONDS,
    'NX',
  );
  return result === 'OK';
}

// Used only during single-instance process recovery. It can reclaim the same
// session's old lock, while leaving a different live session untouched.
async function claimRecoveryLock(sessionId) {
  const normalizedId = normalizeSessionId(sessionId);
  const current = await redis.get(ACTIVE_SESSION_KEY);
  if (current === normalizedId) {
    await redis.set(ACTIVE_SESSION_KEY, normalizedId, 'EX', LOCK_TTL_SECONDS);
    return true;
  }
  if (current) {
    if (!mongoose.isValidObjectId(current)) {
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        ACTIVE_SESSION_KEY,
        current,
      );
    } else {
      const active = await TestSession.findById(current).select('status').lean();
      if (active && ['queued', 'running'].includes(active.status)) return false;
      await redis.eval(
        "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
        1,
        ACTIVE_SESSION_KEY,
        current,
      );
    }
  }
  return acquireLock(normalizedId);
}

async function renewLock(sessionId) {
  const result = await redis.eval(
    "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], ARGV[2]) else return 0 end",
    1,
    ACTIVE_SESSION_KEY,
    normalizeSessionId(sessionId),
    String(LOCK_TTL_SECONDS),
  );
  return result === 1;
}

async function releaseLock(sessionId) {
  await redis.eval(
    "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
    1,
    ACTIVE_SESSION_KEY,
    normalizeSessionId(sessionId),
  );
}

async function requestStop(sessionId) {
  const id = normalizeSessionId(sessionId);
  await TestSession.findByIdAndUpdate(id, { stopRequested: true });
  try {
    await redis.set(`stop_signal:${id}`, '1', 'EX', 3600);
  } catch (err) {
    // MongoDB stores the stop request durably if Redis is temporarily unavailable.
  }
}

async function requestPause(sessionId) {
  const id = normalizeSessionId(sessionId);
  await TestSession.findByIdAndUpdate(id, { pauseRequested: true });
}

async function resumeSession(sessionId) {
  const id = normalizeSessionId(sessionId);
  await TestSession.findByIdAndUpdate(id, { pauseRequested: false });
}

async function isPauseRequested(sessionId) {
  const session = await TestSession.findById(normalizeSessionId(sessionId)).select('pauseRequested').lean();
  return Boolean(session && session.pauseRequested);
}

async function isStopRequested(sessionId) {
  const id = normalizeSessionId(sessionId);
  const [signal, session] = await Promise.all([
    redis.get(`stop_signal:${id}`).catch(() => null),
    TestSession.findById(id).select('stopRequested').lean(),
  ]);
  return signal === '1' || Boolean(session && session.stopRequested);
}

async function clearStopSignal(sessionId) {
  await redis.del(`stop_signal:${normalizeSessionId(sessionId)}`);
}

async function createSession({ chatId, url, visitCount, intervalMinutes }) {
  return TestSession.create({ chatId, url, visitCount, intervalMinutes, status: 'queued' });
}

async function getSessionById(sessionId) {
  return TestSession.findById(normalizeSessionId(sessionId));
}

async function getRecoverableSessions() {
  return TestSession.find({ status: { $in: ['queued', 'running'] } }).sort({ createdAt: 1 });
}

async function getUnnotifiedFinishedSessions() {
  return TestSession.find({
    status: { $in: ['completed', 'stopped', 'failed'] },
    completionNotificationPending: true,
  }).sort({ finishedAt: 1 });
}

async function setStatusMessageId(sessionId, statusMessageId) {
  return TestSession.findByIdAndUpdate(
    normalizeSessionId(sessionId),
    { statusMessageId },
    { new: true },
  );
}

async function syncVisitCounts(session) {
  const counts = await VisitLog.aggregate([
    { $match: { sessionId: session._id, status: { $in: ['success', 'failed'] } } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const totals = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]));
  session.completedVisits = totals.success || 0;
  session.failedVisits = totals.failed || 0;
  await session.save();
  return session;
}

async function markNotificationSent(sessionId) {
  return TestSession.findByIdAndUpdate(
    normalizeSessionId(sessionId),
    { completionNotifiedAt: new Date(), completionNotificationPending: false },
  );
}

async function markSessionFailed(sessionId, reason) {
  return TestSession.findByIdAndUpdate(
    normalizeSessionId(sessionId),
    { status: 'failed', finishedAt: new Date(), failureReason: reason },
    { new: true },
  );
}

module.exports = {
  LOCK_TTL_SECONDS,
  getActiveSessionId,
  acquireLock,
  claimRecoveryLock,
  renewLock,
  releaseLock,
  requestStop,
  requestPause,
  resumeSession,
  isPauseRequested,
  isStopRequested,
  clearStopSignal,
  createSession,
  getSessionById,
  getRecoverableSessions,
  getUnnotifiedFinishedSessions,
  setStatusMessageId,
  syncVisitCounts,
  markNotificationSent,
  markSessionFailed,
};
