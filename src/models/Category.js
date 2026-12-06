'use strict';

const { query } = require('../config/db');

const CATEGORY_COLUMNS = `
  c.id,
  c.name,
  c.description,
  c.is_active,
  c.created_at,
  c.updated_at
`;

async function listActive() {
  const { rows } = await query(
    `SELECT c.id,
            c.name,
            c.description,
            count(p.id)::int AS product_count,
            count(p.id) FILTER (WHERE p.stock > 0)::int AS available_count
       FROM categories c
       LEFT JOIN products p
         ON p.category_id = c.id
        AND p.is_active = true
      WHERE c.is_active = true
      GROUP BY c.id
      ORDER BY c.name ASC`,
  );

  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    productCount: row.product_count,
    availableCount: row.available_count,
  }));
}

async function listAdmin({ search = '', status = '' } = {}) {
  const values = [];
  const conditions = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(c.name ILIKE $${values.length} OR c.description ILIKE $${values.length})`);
  }

  if (status === 'active') {
    conditions.push('c.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('c.is_active = false');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${CATEGORY_COLUMNS},
            count(p.id)::int AS product_count,
            count(p.id) FILTER (WHERE p.is_active = true)::int AS active_product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       ${where}
      GROUP BY c.id
      ORDER BY c.is_active DESC, c.name ASC`,
    values,
  );

  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    isActive: row.is_active === true,
    productCount: row.product_count,
    activeProductCount: row.active_product_count,
    createdAt: row.created_at,
  }));
}

async function findById(id) {
  const { rows } = await query(
    `SELECT ${CATEGORY_COLUMNS}
       FROM categories c
      WHERE c.id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

async function nameExists(name, excludeId = null) {
  const { rowCount } = await query(
    `SELECT 1
       FROM categories
      WHERE lower(name) = lower($1)
        AND ($2::bigint IS NULL OR id <> $2::bigint)
      LIMIT 1`,
    [name, excludeId],
  );

  return rowCount > 0;
}

async function create({ name, description }) {
  const { rows } = await query(
    `INSERT INTO categories (name, description, is_active)
     VALUES ($1, $2, true)
     RETURNING id`,
    [name, description || null],
  );

  return findById(rows[0].id);
}

async function update({ id, name, description }) {
  await query(
    `UPDATE categories
        SET name = $2,
            description = $3
      WHERE id = $1`,
    [id, name, description || null],
  );

  return findById(id);
}

async function setActive(id, isActive) {
  await query('UPDATE categories SET is_active = $2 WHERE id = $1', [
    id,
    isActive,
  ]);

  return findById(id);
}

module.exports = {
  listActive,
  listAdmin,
  findById,
  nameExists,
  create,
  update,
  setActive,
};
