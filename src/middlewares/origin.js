'use strict';

const { renderForbidden, wantsJson } = require('./errors');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const source = req.get('origin') || req.get('referer');

  // Los clientes que no son navegadores no envían Origin/Referer.
  if (!source) {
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
