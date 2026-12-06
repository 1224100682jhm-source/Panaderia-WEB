'use strict';

function collapseSpaces(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeEmail(value) {
  return collapseSpaces(value).toLowerCase();
}

function normalizePhone(value) {
  return String(value ?? '').replace(/\D/g, '');
}

function normalizeRole(value) {
  return String(value ?? '').trim().toLowerCase();
}

function safeReturnTo(value, fallback = '/') {
  if (typeof value !== 'string') {
    return fallback;
  }

  const trimmed = value.trim();

  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n]/.test(trimmed)
  ) {
    return fallback;
  }

  return trimmed;
}

module.exports = {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
  normalizeRole,
  safeReturnTo,
};
