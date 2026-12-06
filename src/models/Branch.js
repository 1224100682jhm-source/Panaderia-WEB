'use strict';

const { query } = require('../config/db');

function runner(client) {
  return client || { query };
}

async function listActive({ client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active
       FROM branches
      WHERE is_active = true
      ORDER BY name ASC`,
  );

  return rows;
}

async function findById(id, { client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active
       FROM branches
      WHERE id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

module.exports = {
  listActive,
  findById,
};
