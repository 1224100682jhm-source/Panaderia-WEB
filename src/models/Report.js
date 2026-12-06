'use strict';

const { query } = require('../config/db');

// Los periodos acordados se traducen a las unidades que entiende date_trunc.
const PERIOD_UNITS = Object.freeze({
  dia: 'day',
  semana: 'week',
  mes: 'month',
});

const TIMEZONE = 'America/Mexico_City';

function unitFor(period) {
  return PERIOD_UNITS[period] || null;
}

// Devuelve el rango [inicio, fin) en timestamptz usando la zona local. El fin es
// exclusivo para evitar contar dos veces el instante de cambio de periodo.
async function getRange(period, now = null) {
  const unit = unitFor(period);

  if (!unit) {
    throw new Error(`Periodo de reporte no válido: ${period}`);
  }

  const { rows } = await query(
    `WITH base AS (
       SELECT date_trunc($1::text, COALESCE($2::timestamptz, now()) AT TIME ZONE $3::text) AS local_start
     )
     SELECT (local_start AT TIME ZONE $3::text) AS start_at,
            ((local_start + CASE $1::text
                WHEN 'day' THEN interval '1 day'
                WHEN 'week' THEN interval '7 days'
                WHEN 'month' THEN interval '1 month'
              END) AT TIME ZONE $3::text) AS end_at
       FROM base`,
    [unit, now, TIMEZONE],
  );

  return rows[0];
}

async function totals(startAt, endAt) {
  const { rows } = await query(
    `SELECT
       (SELECT count(*)::int
          FROM orders o
         WHERE o.status = 'entregado'
           AND o.created_at >= $1
           AND o.created_at < $2) AS sales,
       (SELECT COALESCE(sum(p.amount), 0)
          FROM orders o
          JOIN payments p ON p.order_id = o.id
         WHERE o.status = 'entregado'
           AND p.status = 'validated'
           AND o.created_at >= $1
           AND o.created_at < $2) AS revenue,
       (SELECT COALESCE(sum(oi.quantity), 0)::int
          FROM orders o
          JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'entregado'
           AND o.created_at >= $1
           AND o.created_at < $2) AS units`,
    [startAt, endAt],
  );

  return rows[0];
}

async function topProducts(startAt, endAt) {
  const { rows } = await query(
    `SELECT oi.product_name AS name,
            sum(oi.quantity)::int AS units,
            COALESCE(sum(oi.line_total), 0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'entregado'
        AND o.created_at >= $1
        AND o.created_at < $2
      GROUP BY oi.product_name
      ORDER BY units DESC, revenue DESC, name ASC
      LIMIT 5`,
    [startAt, endAt],
  );

  return rows;
}

async function hourlyActivity(startAt, endAt) {
  const { rows } = await query(
    `SELECT EXTRACT(HOUR FROM (o.created_at AT TIME ZONE $3::text))::int AS hour,
            count(*)::int AS orders
       FROM orders o
      WHERE o.status = 'entregado'
        AND o.created_at >= $1
        AND o.created_at < $2
      GROUP BY 1
      ORDER BY 1`,
    [startAt, endAt, TIMEZONE],
  );

  return rows;
}

module.exports = {
  PERIOD_UNITS,
  TIMEZONE,
  getRange,
  totals,
  topProducts,
  hourlyActivity,
};
