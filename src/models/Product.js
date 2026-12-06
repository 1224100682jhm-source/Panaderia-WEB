'use strict';

const { query } = require('../config/db');

// El descuento vigente se resuelve en la consulta para que el precio final
// siempre use la mejor promoción activa del producto o de su categoría.
const PRODUCT_COLUMNS = `
  p.id,
  p.sku,
  p.name,
  p.description,
  p.category_id,
  p.base_price,
  p.discount_percent,
  p.stock,
  p.min_stock,
  p.image_url,
  p.is_active,
  p.is_seasonal,
  p.created_at,
  p.updated_at,
  c.name AS category_name,
  c.is_active AS category_active,
  COALESCE(best_promo.discount_percent, 0) AS promotion_discount_percent,
  best_promo.name AS promotion_name
`;

const PRODUCT_FROM = `
  FROM products p
  JOIN categories c ON c.id = p.category_id
  LEFT JOIN LATERAL (
    SELECT pr.name, pr.discount_percent
      FROM promotions pr
     WHERE pr.is_active = true
       AND now() BETWEEN pr.starts_at AND pr.ends_at
       AND (pr.product_id = p.id OR pr.category_id = p.category_id)
     ORDER BY pr.discount_percent DESC, pr.id ASC
     LIMIT 1
  ) best_promo ON true
`;

async function list({ categoryId = null, search = '' } = {}) {
  const values = [];
  const conditions = ['p.is_active = true', 'c.is_active = true'];

  if (categoryId) {
    values.push(categoryId);
    conditions.push(`p.category_id = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length} OR p.sku ILIKE $${values.length})`,
    );
  }

  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS}
       ${PRODUCT_FROM}
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.id ASC`,
    values,
  );

  return rows;
}

async function findById(
  id,
  { includeInactive = false, client = null } = {},
) {
  const conditions = ['p.id = $1'];

  if (!includeInactive) {
    conditions.push('p.is_active = true', 'c.is_active = true');
  }

  const db = client || { query };
  const { rows } = await db.query(
    `SELECT ${PRODUCT_COLUMNS}
       ${PRODUCT_FROM}
      WHERE ${conditions.join(' AND ')}
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

async function findByIds(
  ids,
  { client = null, forUpdate = false } = {},
) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const db = client || { query };
  const { rows } = await db.query(
    `SELECT ${PRODUCT_COLUMNS}
       ${PRODUCT_FROM}
      WHERE p.id = ANY($1::bigint[])
        AND c.is_active = true
      ORDER BY p.id ASC
      ${forUpdate ? 'FOR UPDATE OF p' : ''}`,
    [ids],
  );

  return rows;
}

// Bloquea las filas de producto para descontar existencias de una sola vez.
// Debe usarse dentro de una transacción que también acepte el pedido.
async function lockStock(client, ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const { rows } = await client.query(
    `SELECT id, name, stock, is_active
       FROM products
      WHERE id = ANY($1::bigint[])
      ORDER BY id ASC
      FOR UPDATE`,
    [ids],
  );

  return rows;
}

async function decrementStock(client, id, quantity) {
  const { rows } = await client.query(
    `UPDATE products
        SET stock = stock - $2::int
      WHERE id = $1
        AND stock >= $2::int
      RETURNING id, stock`,
    [id, quantity],
  );

  return rows[0] || null;
}

function buildAdminFilters({ search = '', categoryId = null, status = '' } = {}) {
  const values = [];
  const conditions = [];

  if (categoryId) {
    values.push(categoryId);
    conditions.push(`p.category_id = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(
      `(p.name ILIKE $${values.length} OR p.description ILIKE $${values.length} OR p.sku ILIKE $${values.length})`,
    );
  }

  if (status === 'active') {
    conditions.push('p.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('p.is_active = false');
  } else if (status === 'out') {
    conditions.push('p.stock = 0');
  } else if (status === 'low') {
    conditions.push('p.is_active = true', 'p.stock > 0', 'p.stock <= p.min_stock');
  } else if (status === 'seasonal') {
    conditions.push('p.is_seasonal = true');
  }

  return { values, conditions };
}

// Lista interna: incluye productos inactivos y categorías inactivas.
async function listAdmin({
  search = '',
  categoryId = null,
  status = '',
  page = 1,
  perPage = 10,
} = {}) {
  const { values, conditions } = buildAdminFilters({
    search,
    categoryId,
    status,
  });
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(
    `SELECT count(*)::int AS total
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ${where}`,
    values,
  );

  const offset = (page - 1) * perPage;
  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS}
       ${PRODUCT_FROM}
       ${where}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    [...values, perPage, offset],
  );

  return { rows, total: count.rows[0].total };
}

async function listLowStock() {
  const { rows } = await query(
    `SELECT p.id, p.sku, p.name, p.stock, p.min_stock, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = true
        AND c.is_active = true
        AND p.stock <= p.min_stock
      ORDER BY p.stock ASC, p.name ASC`,
  );

  return rows;
}

async function skuExists(sku, excludeId = null) {
  const { rowCount } = await query(
    `SELECT 1
       FROM products
      WHERE upper(sku) = upper($1)
        AND ($2::bigint IS NULL OR id <> $2::bigint)
      LIMIT 1`,
    [sku, excludeId],
  );

  return rowCount > 0;
}

async function create({
  sku,
  name,
  description,
  categoryId,
  basePrice,
  discountPercent,
  stock,
  minStock,
  imageUrl,
  isSeasonal,
  isActive = true,
}) {
  const { rows } = await query(
    `INSERT INTO products
       (sku, name, description, category_id, base_price, discount_percent,
        stock, min_stock, image_url, is_active, is_seasonal)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      sku,
      name,
      description || null,
      categoryId,
      basePrice,
      discountPercent,
      stock,
      minStock,
      imageUrl || null,
      isActive,
      isSeasonal,
    ],
  );

  return findById(rows[0].id, { includeInactive: true });
}

async function update({
  id,
  sku,
  name,
  description,
  categoryId,
  basePrice,
  discountPercent,
  stock,
  minStock,
  imageUrl,
  isSeasonal,
  isActive = true,
}) {
  await query(
    `UPDATE products
        SET sku = $2,
            name = $3,
            description = $4,
            category_id = $5,
            base_price = $6,
            discount_percent = $7,
            stock = $8,
            min_stock = $9,
            image_url = $10,
            is_active = $11,
            is_seasonal = $12
      WHERE id = $1`,
    [
      id,
      sku,
      name,
      description || null,
      categoryId,
      basePrice,
      discountPercent,
      stock,
      minStock,
      imageUrl || null,
      isActive,
      isSeasonal,
    ],
  );

  return findById(id, { includeInactive: true });
}

async function setActive(id, isActive) {
  await query('UPDATE products SET is_active = $2 WHERE id = $1', [
    id,
    isActive,
  ]);

  return findById(id, { includeInactive: true });
}

async function updatePrice(id, { basePrice, discountPercent }) {
  await query(
    `UPDATE products
        SET base_price = $2,
            discount_percent = $3
      WHERE id = $1`,
    [id, basePrice, discountPercent],
  );

  return findById(id, { includeInactive: true });
}

module.exports = {
  list,
  listAdmin,
  listLowStock,
  findById,
  findByIds,
  skuExists,
  create,
  update,
  setActive,
  updatePrice,
  lockStock,
  decrementStock,
};
