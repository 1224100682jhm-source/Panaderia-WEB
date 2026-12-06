'use strict';

function flash(req, res, next) {
  const messages = Array.isArray(req.session && req.session.flash)
    ? req.session.flash
    : [];

  if (req.session) {
    delete req.session.flash;
  }

  res.locals.flash = messages;

  req.flash = (type, message) => {
    if (!req.session) {
      return;
    }

    if (!Array.isArray(req.session.flash)) {
      req.session.flash = [];
    }

    req.session.flash.push({ type, message });
  };

  // Los mensajes son de un solo uso. Guardamos la sesión antes de continuar
  // para que una petición inmediata no vuelva a leer el flash ya mostrado.
  if (messages.length > 0 && req.session && typeof req.session.save === 'function') {
    return req.session.save((error) => (error ? next(error) : next()));
  }

  return next();
}

module.exports = flash;
