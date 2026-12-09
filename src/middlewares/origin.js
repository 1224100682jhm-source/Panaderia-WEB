'use strict';

const { randomBytes, timingSafeEqual } = require('node:crypto');
const { renderForbidden, wantsJson } = require('./errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function hasValidCsrfToken(req) {
  const expected = req.session && req.session.csrfToken;
  const provided = req.body && req.body._csrf;

  if (typeof expected !== 'string' || typeof provided !== 'string') {
    return false;
  }

  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);

  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

function originCheck(req, res, next) {
  if (req.path !== '/health' && req.session) {
    if (!req.session.csrfToken) {
      req.session.csrfToken = randomBytes(32).toString('hex');
    }

    res.locals.csrfToken = req.session.csrfToken;
  }

  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const source = req.get('origin') || req.get('referer');

  // Los clientes que no son navegadores no envían Origin/Referer.
  if (!source) {
    return next();
  }

  if (source === 'null' && hasValidCsrfToken(req)) {
    return next();
  }

  try {
    const url = new URL(source);

    if (url.host === req.get('host')) {
      return next();
    }
  } catch (error) {
    // Una cabecera Origin/Referer inválida se rechaza abajo.
  }

  if (wantsJson(req)) {
    return res.status(403).json({ error: { code: 'FORBIDDEN' } });
  }

  return renderForbidden(
    req,
    res,
    'El origen de la solicitud no es válido. Recarga la página e inténtalo de nuevo.',
  );
}

module.exports = originCheck;
