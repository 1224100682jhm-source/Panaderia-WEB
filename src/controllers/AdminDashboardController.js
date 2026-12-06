'use strict';

const ReportService = require('../services/ReportService');
const { isAppError } = require('../utils/errors');

const TITLE = 'Dashboard';

function parsePeriod(value) {
  return ReportService.PERIODS[value] ? value : 'dia';
}

async function index(req, res, next) {
  const period = parsePeriod(req.query.periodo);

  try {
    const data = await ReportService.summary({
      period,
      viewer: req.currentUser,
    });

    return res.render('admin/dashboard', {
      title: TITLE,
      ...data,
    });
  } catch (error) {
    if (isAppError(error) && error.status === 403) {
      return next(error);
    }

    console.error('[dashboard] No se pudo cargar el dashboard:', error);

    return res.status(500).render('admin/dashboard', {
      title: TITLE,
      ...ReportService.emptyFallback(period),
      fatalError:
        'No se pudieron cargar los indicadores. Revisa la conexión con la base de datos e inténtalo de nuevo.',
    });
  }
}

module.exports = {
  index,
  parsePeriod,
};
