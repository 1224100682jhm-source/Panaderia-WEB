'use strict';

const Report = require('../models/Report');
const { AppError } = require('../utils/errors');
const { round2 } = require('../utils/money');

const PERIODS = Object.freeze({
  dia: 'Día',
  semana: 'Semana',
  mes: 'Mes',
});

const PERIOD_OPTIONS = Object.freeze([
  { value: 'dia', label: 'Día' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
]);

const ADMIN_ROLES = ['administrador'];

function normalizePeriod(value) {
  const period = typeof value === 'string' ? value.trim().toLowerCase() : '';

  if (!PERIODS[period]) {
    throw new AppError(
      'INVALID_PERIOD',
      'Selecciona un periodo válido: día, semana o mes.',
      { status: 400 },
    );
  }

  return period;
}

function assertAdmin(viewer) {
  if (!viewer || !ADMIN_ROLES.includes(viewer.role)) {
    throw new AppError(
      'FORBIDDEN',
      'Solo el administrador puede consultar los reportes del negocio.',
      { status: 403 },
    );
  }
}

function hourLabel(hour) {
  const start = `${String(hour).padStart(2, '0')}:00`;
  const end = `${String((hour + 1) % 24).padStart(2, '0')}:00`;
  return `${start}–${end}`;
}

function buildHourly(rows) {
  if (rows.length === 0) {
    return [];
  }

  const counts = new Map(
    rows.map((row) => [Number(row.hour), Number(row.orders)]),
  );

  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')} h`,
    rangeLabel: hourLabel(hour),
    orders: counts.get(hour) || 0,
  }));
}

function emptyFallback(period) {
  const normalized = PERIODS[period] ? period : 'dia';

  return {
    period: normalized,
    periodLabel: PERIODS[normalized],
    periodOptions: PERIOD_OPTIONS,
    range: null,
    sales: 0,
    revenue: 0,
    units: 0,
    averageTicket: 0,
    topProducts: [],
    hourlyActivity: [],
    peakHour: null,
    hasData: false,
    sectionErrors: {},
    fatalError: null,
  };
}

async function summary({ period, viewer, now = null } = {}) {
  assertAdmin(viewer);
  const normalized = normalizePeriod(period);
  const range = await Report.getRange(normalized, now);

  const [totalsResult, productsResult, hoursResult] = await Promise.allSettled([
    Report.totals(range.start_at, range.end_at),
    Report.topProducts(range.start_at, range.end_at),
    Report.hourlyActivity(range.start_at, range.end_at),
  ]);

  const sectionErrors = {};

  if (totalsResult.status === 'rejected') {
    sectionErrors.totals = true;
    console.error('[dashboard] No se pudieron calcular los totales:', totalsResult.reason);
  }
  if (productsResult.status === 'rejected') {
    sectionErrors.products = true;
    console.error(
      '[dashboard] No se pudieron calcular los productos más vendidos:',
      productsResult.reason,
    );
  }
  if (hoursResult.status === 'rejected') {
    sectionErrors.hours = true;
    console.error(
      '[dashboard] No se pudieron calcular las horas de actividad:',
      hoursResult.reason,
    );
  }

  const totals =
    totalsResult.status === 'fulfilled' ? totalsResult.value : null;
  const topProducts =
    productsResult.status === 'fulfilled'
      ? productsResult.value.map((row) => ({
          name: row.name,
          units: Number(row.units),
          revenue: round2(row.revenue),
        }))
      : [];
  const hourRows =
    hoursResult.status === 'fulfilled' ? hoursResult.value : null;
  const hourlyActivity = hourRows ? buildHourly(hourRows) : [];
  const peak = hourRows && hourRows.length > 0
    ? hourRows.reduce((best, row) =>
        Number(row.orders) > Number(best.orders) ? row : best,
      )
    : null;

  const sales = totals ? Number(totals.sales) : 0;
  const revenue = totals ? round2(totals.revenue) : 0;
  const units = totals ? Number(totals.units) : 0;

  return {
    period: normalized,
    periodLabel: PERIODS[normalized],
    periodOptions: PERIOD_OPTIONS,
    range,
    sales,
    revenue,
    units,
    averageTicket: sales > 0 ? round2(revenue / sales) : 0,
    topProducts,
    hourlyActivity,
    peakHour: peak
      ? {
          hour: Number(peak.hour),
          label: hourLabel(Number(peak.hour)),
          orders: Number(peak.orders),
        }
      : null,
    hasData: sales > 0,
    sectionErrors,
    fatalError: null,
  };
}

module.exports = {
  PERIODS,
  PERIOD_OPTIONS,
  normalizePeriod,
  summary,
  emptyFallback,
};
