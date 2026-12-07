'use strict';

const { renderForbidden, wantsJson } = require('./errors');
const { isValidCsrfToken } = require('./csrf');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const INVALID_ORIGIN_MESSAGE =
  'El origen de la solicitud no es válido. Recarga la página e inténtalo de nuevo.';

function deny(req, res) {
  if (wantsJson(req)) {
    return res.status(403).json({ error: { code: 'FORBIDDEN' } });
  }

  return renderForbidden(req, res, INVALID_ORIGIN_MESSAGE);
}

function isOpaqueOrigin(source) {
  // Los navegadores envían el literal "null" cuando la página que envía el
  // formulario se cargó desde file:, data:, blob: o un contexto sandbox sin
  // origen propio.
  return source.trim().toLowerCase() === 'null';
}

function originCheck(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const source = req.get('origin') || req.get('referer');

  // Los clientes que no son navegadores no envían Origin/Referer. La petición
  // sigue siendo válida solo si supera la comprobación CSRF obligatoria.
  if (!source) {
    return next();
  }

  if (isOpaqueOrigin(source)) {
    // Un origen opaco no identifica a la aplicación, pero puede ser legítimo
    // (por ejemplo, una página local o un contenedor aislado). Solo se acepta
    // si trae el token CSRF de la sesión; nunca se acepta por sí solo.
    if (isValidCsrfToken(req)) {
      return next();
    }

    return deny(req, res);
  }

  try {
    const url = new URL(source);

    if (url.host === req.get('host')) {
      return next();
    }
  } catch (error) {
    // Una cabecera Origin/Referer inválida se rechaza abajo.
  }

  return deny(req, res);
}

module.exports = originCheck;
