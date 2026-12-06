'use strict';

// express-session escribe la respuesta antes de que termine de guardar la
// sesión en PostgreSQL. En un redirect eso permite que la siguiente petición
// lea una sesión todavía vieja (carrito o mensajes flash perdidos). Guardamos
// explícitamente antes de redirigir para que el cambio ya esté persistido.
function saveSessionBeforeRedirect(req, res, next) {
  const originalRedirect = res.redirect.bind(res);

  res.redirect = function redirect(...args) {
    if (!req.session || typeof req.session.save !== 'function') {
      return originalRedirect(...args);
    }

    // No crea una sesión vacía cuando un invitado solo sigue un redirect.
    const hasData = Object.keys(req.session).some((key) => key !== 'cookie');

    if (!hasData && !req.headers.cookie) {
      return originalRedirect(...args);
    }

    return req.session.save((error) => {
      if (error) {
        return next(error);
      }

      return originalRedirect(...args);
    });
  };

  next();
}

module.exports = saveSessionBeforeRedirect;
