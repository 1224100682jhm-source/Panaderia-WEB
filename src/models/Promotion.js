'use strict';

const { query } = require('../config/db');

const ADMIN_COLUMNS = `
  pr.id,
  pr.name,
  pr.description,
  pr.discount_percent,
  pr.starts_at,
  pr.ends_at,
  pr.product_id,
  pr.category_id,
  pr.is_active,
  pr.created_at,
  p.name AS product_name,
  p.stock AS product_stock,
  p.is_active AS product_active,
  pc.name AS product_category_name,
  c.name AS target_category_name,
  c.is_active AS category_active
`;

const ADMIN_FROM = `
  FROM promotions pr
  LEFT JOIN products p ON p.id = pr.product_id
  LEFT JOIN categories pc ON pc.id = p.category_id
  LEFT JOIN categories c ON c.id = pr.category_id
`;

// Solo promociones vigentes cuyo objetivo siga visible. Para un producto se
// exige existencia; para una categoría basta que siga activa.
async function listActive() {
  const { rows } = await query(
    `SELECT pr.id,
            pr.name,
            pr.description,
            pr.discount_percent,
            pr.starts_at,
            pr.ends_at,
            pr.product_id,
            pr.category_id,
            p.name AS product_name,
            p.stock AS product_stock,
            p.is_active AS product_active,
            p.image_url AS product_image,
            COALESCE(pc.name, c.name) AS category_name
       FROM promotions pr
       LEFT JOIN products p ON p.id = pr.product_id
       LEFT JOIN categories pc ON pc.id = p.category_id
       LEFT JOIN categories c ON c.id = pr.category_id
      WHERE pr.is_active = true
        AND now() BETWEEN pr.starts_at AND pr.ends_at
        AND (
          (pr.product_id IS NOT NULL AND p.is_active = true AND p.stock > 0)
          OR (pr.category_id IS NOT NULL AND c.is_active = true)
        )
      ORDER BY pr.discount_percent DESC, pr.name ASC`,
  );

  return rows;
}

async function listAdmin({ search = '', status = '', targetType = '' } = {}) {
  const values = [];
  const conditions = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(pr.name ILIKE $${values.length} OR pr.description ILIKE $${values.length} OR p.name ILIKE $${values.length} OR c.name ILIKE $${values.length})`,
    );
  }

  if (status === 'active') {
    conditions.push(
      'pr.is_active = true',
      'now() BETWEEN pr.starts_at AND pr.ends_at',
    );
  } else if (status === 'scheduled') {
    conditions.push('pr.is_active = true', 'pr.starts_at > now()');
  } else if (status === 'expired') {
    conditions.push('pr.is_active = true', 'pr.ends_at < now()');
  } else if (status === 'paused') {
    conditions.push('pr.is_active = false');
  }

  if (targetType === 'producto') {
    conditions.push('pr.product_id IS NOT NULL');
  } else if (targetType === 'categoria') {
    conditions.push('pr.category_id IS NOT NULL');
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT ${ADMIN_COLUMNS}
       ${ADMIN_FROM}
       ${where}
      ORDER BY pr.created_at DESC, pr.id DESC`,
    values,
  );

  return rows;
}

async function findById(id) {
  const { rows } = await query(
    `SELECT ${ADMIN_COLUMNS}
       ${ADMIN_FROM}
      WHERE pr.id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

async function create({
  name,
  description,
  discountPercent,
  startsAt,
  endsAt,
  productId = null,
  categoryId = null,
  isActive = true,
}) {
  const { rows } = await query(
    `INSERT INTO promotions
       (name, description, discount_percent, starts_at, ends_at,
        product_id, category_id, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      name,
      description || null,
      discountPercent,
      startsAt,
      endsAt,
      productId,
      categoryId,
      isActive,
    ],
  );

  return findById(rows[0].id);
}

async function update({
  id,
  name,
  description,
  discountPercent,
  startsAt,
  endsAt,
  productId = null,
  categoryId = null,
  isActive = true,
}) {
  await query(
    `UPDATE promotions
        SET name = $2,
            description = $3,
            discount_percent = $4,
            starts_at = $5,
            ends_at = $6,
            product_id = $7,
            category_id = $8,
            is_active = $9
      WHERE id = $1`,
    [
      id,
      name,
      description || null,
      discountPercent,
      startsAt,
      endsAt,
      productId,
      categoryId,
      isActive,
    ],
  );

  return findById(id);
}

async function setActive(id, isActive) {
  await query('UPDATE promotions SET is_active = $2 WHERE id = $1', [
    id,
    isActive,
  ]);

  return findById(id);
}

module.exports = {
  listActive,
  listAdmin,
  findById,
  create,
  update,
  setActive,
};
