'use strict';

const { query } = require('../config/db');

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

module.exports = { listActive };
