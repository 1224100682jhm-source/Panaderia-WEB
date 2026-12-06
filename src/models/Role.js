'use strict';

const { query } = require('../config/db');
const { STAFF_ROLE_SLUGS } = require('../utils/permissions');

async function listStaff() {
  const { rows } = await query(
    `SELECT id, slug, name, description
       FROM roles
      WHERE slug = ANY($1::text[])
      ORDER BY CASE slug
                 WHEN 'administrador' THEN 1
                 WHEN 'empleado' THEN 2
                 WHEN 'cocina' THEN 3
                 WHEN 'repartidor' THEN 4
                 ELSE 5
               END`,
    [STAFF_ROLE_SLUGS],
  );

  return rows;
}

async function findBySlug(slug) {
  const { rows } = await query(
    'SELECT id, slug, name, description FROM roles WHERE slug = $1 LIMIT 1',
    [slug],
  );

  return rows[0] || null;
}

module.exports = { listStaff, findBySlug };
