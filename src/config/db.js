'use strict';

const { Pool } = require('pg');
const { db } = require('./env');

const pool = new Pool({
  host: db.host,
  port: db.port,
  database: db.database,
  user: db.user,
  password: db.password,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  application_name: 'panaderia-web',
});

pool.on('error', (error) => {
  console.error('Error inesperado en el pool de PostgreSQL:', error.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(callback) {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('No se pudo revertir la transacción:', rollbackError.message);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function checkConnection() {
  const { rows } = await query(
    'SELECT current_database() AS database, current_user AS user, now() AS server_time',
  );
  return rows[0];
}

async function waitForConnection({ attempts = 10, delayMs = 2_000 } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await checkConnection();
    } catch (error) {
      lastError = error;
      console.warn(
        `PostgreSQL no disponible (intento ${attempt}/${attempts}): ${error.message}`,
      );
      if (attempt < attempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}

async function closePool() {
  await pool.end();
}

module.exports = {
  pool,
  query,
  withTransaction,
  checkConnection,
  waitForConnection,
  closePool,
};
