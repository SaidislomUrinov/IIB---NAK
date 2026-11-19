const logger = require('./logger');

const CLICKABLE_SELECTORS = [
  'button',
  '[role="button"]',
  'a[href]',
  'input[type="button"]',
  'input[type="submit"]',
  '[onclick]',
  '[class*="btn"]',
  '[class*="button"]',
];

async function clickRandomElement(page) {
  const locator = page.locator(CLICKABLE_SELECTORS.join(', '));
  const count = await locator.count();
  const visibleIndexes = [];

  for (let i = 0; i < count; i += 1) {
    if (await locator.nth(i).isVisible().catch(() => false)) visibleIndexes.push(i);
  }

  if (!visibleIndexes.length) {
    logger.warn('Ko‘rinadigan bosish mumkin bo‘lgan element topilmadi');
    return false;
  }

  const index = visibleIndexes[Math.floor(Math.random() * visibleIndexes.length)];
  try {
    await locator.nth(index).click({ timeout: 5000 });
    return true;
  } catch (err) {
    logger.warn('Tasodifiy elementni bosishda xato:', err.message);
    return false;
  }
}

module.exports = { clickRandomElement };
