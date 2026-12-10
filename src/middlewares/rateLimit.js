'use strict';

const rateLimit = require('express-rate-limit');
const { isDevelopment } = require('../config/env');

function limitHandler(message) {
  return (req, res) => {
    if ((req.get('accept') || '').includes('application/json')) {
      return res.status(429).json({
        error: { code: 'RATE_LIMITED', message },
      });
    }

    return res.status(429).render('errors/429', {
      title: 'Demasiados intentos',
      message,
    });
  };
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDevelopment ? 60 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler(
    'Demasiados intentos de acceso. Espera unos minutos e inténtalo de nuevo.',
  ),
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: isDevelopment ? 30 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler(
    'Demasiados registros desde esta conexión. Espera un momento e inténtalo de nuevo.',
  ),
});

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDevelopment ? 60 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler(
    'Demasiados intentos de confirmar pedidos. Espera unos minutos e inténtalo de nuevo.',
  ),
});

const guestOrderLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isDevelopment ? 60 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: limitHandler(
    'Demasiados intentos de consulta. Espera unos minutos e inténtalo de nuevo.',
  ),
});

module.exports = {
  loginLimiter,
  registerLimiter,
  checkoutLimiter,
  guestOrderLookupLimiter,
};
