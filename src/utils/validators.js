function isValidUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isPositiveInteger(value) {
  const normalized = String(value).trim();
  return /^[1-9][0-9]*$/.test(normalized) && Number.isSafeInteger(Number(normalized));
}

module.exports = { isValidUrl, isPositiveInteger };
