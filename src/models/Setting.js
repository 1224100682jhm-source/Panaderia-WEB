'use strict';

const { query } = require('../config/db');

function runner(client) {
  return client || { query };
}

async function get(key, { client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT key, value, updated_at
       FROM settings
      WHERE key = $1
      LIMIT 1`,
    [key],
  );

  return rows[0] || null;
}

module.exports = {
  get,
};
