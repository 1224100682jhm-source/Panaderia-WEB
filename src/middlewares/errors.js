'use strict';

function notFound(req, res) {
  if (req.accepts(['html', 'json']) === 'json') {
    return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  }

  return res.status(404).render('errors/404', { title: 'Página no encontrada' });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  console.error(error);

  if (req.accepts(['html', 'json']) === 'json') {
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
  }

  return res.status(500).render('errors/500', { title: 'Error interno' });
}

module.exports = { notFound, errorHandler };
