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
  c.name AS category_name,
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
  const conditions = ['p.is_active = true'];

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
    conditions.push('p.is_active = true');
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

module.exports = {
  list,
  findById,
  findByIds,
  lockStock,
  decrementStock,
};
