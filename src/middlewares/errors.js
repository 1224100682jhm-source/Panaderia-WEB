'use strict';

function wantsJson(req) {
  return (req.get('accept') || '').includes('application/json');
}

function renderForbidden(req, res, message = 'No tienes permiso para realizar esta acción.') {
  return res.status(403).render('errors/403', {
    title: 'Sin permiso',
    message,
  });
}

function notFound(req, res) {
  if (wantsJson(req)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  }

  return res.status(404).render('errors/404', { title: 'Página no encontrada' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.status && error.status < 500) {
    if (wantsJson(req)) {
      return res.status(error.status).json({
        error: {
          code: error.code || 'REQUEST_ERROR',
          message: error.message,
        },
      });
    }

    return res.status(error.status).render('errors/403', {
      title: 'Solicitud rechazada',
      message: error.message,
    });
  }

  console.error(error);

  if (wantsJson(req)) {
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
  }

  return res.status(500).render('errors/500', { title: 'Error interno' });
}

module.exports = { notFound, errorHandler, renderForbidden, wantsJson };
