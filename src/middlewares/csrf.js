'use strict';

const crypto = require('node:crypto');
const { renderForbidden, wantsJson } = require('./errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const TOKEN_EXEMPT_PATHS = new Set(['/health']);
const TOKEN_BYTES = 32;

function createSecret() {
  return crypto.randomBytes(TOKEN_BYTES).toString('base64url');
}

function ensureSecret(req) {
  if (!req.session) {
    return null;
  }

  if (typeof req.session.csrfSecret !== 'string' || !req.session.csrfSecret) {
    req.session.csrfSecret = createSecret();
  }

  return req.session.csrfSecret;
}

function suppliedToken(req) {
  const header = req.get('x-csrf-token');

  if (typeof header === 'string' && header) {
    return header.trim();
  }

  if (req.body && typeof req.body._csrf === 'string') {
    return req.body._csrf.trim();
  }

  return '';
}

function tokensMatch(expected, supplied) {
  if (typeof expected !== 'string' || !expected) {
    return false;
  }

  if (typeof supplied !== 'string' || !supplied) {
    return false;
  }

  const expectedBuffer = Buffer.from(expected, 'utf8');
  const suppliedBuffer = Buffer.from(supplied, 'utf8');

  return (
    expectedBuffer.length === suppliedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
  );
}

// La comprobación de origen usa esta función para no aceptar un `Origin: null`
// sin un token CSRF válido de la misma sesión.
function isValidCsrfToken(req, token = suppliedToken(req)) {
  return tokensMatch(req.session && req.session.csrfSecret, token);
}

function rejectCsrf(req, res) {
  const message =
    'La solicitud no es válida o el token de seguridad expiró. Recarga la página e inténtalo de nuevo.';

  if (wantsJson(req)) {
    return res.status(403).json({
      error: { code: 'CSRF_INVALID', message },
    });
  }

  return renderForbidden(req, res, message);
}

function csrfProtection(req, res, next) {
  // En una solicitud segura se crea el token si todavía no existe. No se crea
  // una sesión nueva al rechazar un POST inválido.
  if (SAFE_METHODS.has(req.method)) {
    if (TOKEN_EXEMPT_PATHS.has(req.path)) {
      return next();
    }

    res.locals.csrfToken = ensureSecret(req) || '';
    return next();
  }

  res.locals.csrfToken =
    (req.session && req.session.csrfSecret) || '';

  if (isValidCsrfToken(req)) {
    return next();
  }

  return rejectCsrf(req, res);
}

module.exports = {
  csrfProtection,
  isValidCsrfToken,
  suppliedToken,
};
