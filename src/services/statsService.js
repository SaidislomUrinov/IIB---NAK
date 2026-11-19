function formatProgress(session) {
  const { visitCount, completedVisits, failedVisits, status, url } = session;
  const remaining = Math.max(visitCount - completedVisits, 0);
  const intervalMinutes = session.intervalMinutes || session.durationMinutes || 1;
  const progress = visitCount
    ? Math.min(10, Math.max(0, Math.floor((completedVisits / visitCount) * 10)))
    : 0;
  const bar = `${'█'.repeat(progress)}${'░'.repeat(10 - progress)}`;
  const paused = Boolean(session.pauseRequested);
  const statusEmoji = paused ? '⏸' : ({
    running: '🔄',
    completed: '✅',
    stopped: '🛑',
    failed: '⚠️',
  }[status] || '•');

  const statusLabel = paused ? 'Pauzada' : ({ queued: 'Navbatda', running: 'Jarayonda', completed: 'Yakunlandi', stopped: 'To‘xtatildi', failed: 'Xatolik' }[status] || status);
  return [
    `${statusEmoji} ${statusLabel}`,
    '',
    bar,
    `✅ Muvaffaqiyatli: ${completedVisits}/${visitCount}`,
    `⚠️ Xatolik: ${failedVisits}   ·   ⏳ Qoldi: ${remaining}`,
    `🕒 Urinishlar oralig‘i: ${intervalMinutes} daqiqa`,
    `🔗 ${url}`,
  ].join('\n');
}

module.exports = { formatProgress };
