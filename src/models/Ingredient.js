'use strict';

const { query } = require('../config/db');

const COLUMNS = `
  id,
  name,
  quantity,
  unit,
  min_quantity,
  is_active,
  created_at,
  updated_at
`;

function buildFilters({ search = '', status = '' } = {}) {
  const values = [];
  const conditions = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(name ILIKE $${values.length} OR unit ILIKE $${values.length})`);
  }

  if (status === 'low') {
    conditions.push('is_active = true', 'quantity <= min_quantity');
  } else if (status === 'out') {
    conditions.push('is_active = true', 'quantity <= 0');
  } else if (status === 'active') {
    conditions.push('is_active = true');
  } else if (status === 'inactive') {
    conditions.push('is_active = false');
  }

  return { values, conditions };
}

async function list({
  search = '',
  status = '',
  page = 1,
  perPage = 15,
} = {}) {
  const { values, conditions } = buildFilters({ search, status });
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(
    `SELECT count(*)::int AS total FROM ingredients ${where}`,
    values,
  );
  const offset = (page - 1) * perPage;
  const { rows } = await query(
    `SELECT ${COLUMNS}
       FROM ingredients
       ${where}
      ORDER BY is_active DESC,
               (quantity <= min_quantity) DESC,
               name ASC
      LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    [...values, perPage, offset],
  );

  return { rows, total: count.rows[0].total };
}

async function listLowStock() {
  const { rows } = await query(
    `SELECT ${COLUMNS}
       FROM ingredients
      WHERE is_active = true
        AND quantity <= min_quantity
      ORDER BY (quantity <= 0) DESC, quantity ASC, name ASC`,
  );

  return rows;
}

async function summary() {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE is_active = true)::int AS active_count,
            count(*) FILTER (WHERE is_active = false)::int AS inactive_count,
            count(*) FILTER (
              WHERE is_active = true AND quantity <= min_quantity
            )::int AS low_count,
            count(*) FILTER (
              WHERE is_active = true AND quantity <= 0
            )::int AS out_count
       FROM ingredients`,
  );

  return rows[0];
}

async function findById(id, { client = null, forUpdate = false } = {}) {
  const db = client || { query };
  const { rows } = await db.query(
    `SELECT ${COLUMNS}
       FROM ingredients
      WHERE id = $1
      LIMIT 1
      ${forUpdate ? 'FOR UPDATE' : ''}`,
    [id],
  );

  return rows[0] || null;
}

async function nameExists(name, excludeId = null) {
  const { rowCount } = await query(
    `SELECT 1
       FROM ingredients
      WHERE lower(name) = lower($1)
        AND ($2::bigint IS NULL OR id <> $2::bigint)
      LIMIT 1`,
    [name, excludeId],
  );

  return rowCount > 0;
}

async function create({
  name,
  quantity,
  unit,
  minQuantity,
  isActive = true,
  client = null,
}) {
  const db = client || { query };
  const { rows } = await db.query(
    `INSERT INTO ingredients (name, quantity, unit, min_quantity, is_active)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [name, quantity, unit, minQuantity, isActive],
  );

  return findById(rows[0].id, { client });
}

async function update({ id, name, unit, minQuantity, isActive = true }) {
  await query(
    `UPDATE ingredients
        SET name = $2,
            unit = $3,
            min_quantity = $4,
            is_active = $5
      WHERE id = $1`,
    [id, name, unit, minQuantity, isActive],
  );

  return findById(id);
}

async function setActive(id, isActive) {
  await query('UPDATE ingredients SET is_active = $2 WHERE id = $1', [
    id,
    isActive,
  ]);

  return findById(id);
}

async function updateQuantity(client, id, quantity) {
  const { rows } = await client.query(
    `UPDATE ingredients
        SET quantity = $2
      WHERE id = $1
      RETURNING id, quantity`,
    [id, quantity],
  );

  return rows[0] || null;
}

module.exports = {
  list,
  listLowStock,
  summary,
  findById,
  nameExists,
  create,
  update,
  setActive,
  updateQuantity,
};
