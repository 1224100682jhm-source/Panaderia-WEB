'use strict';

const { query } = require('../config/db');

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

module.exports = { listActive };
