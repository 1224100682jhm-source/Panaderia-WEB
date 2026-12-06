'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pool, query } = require('../src/config/db');

// El seed es idempotente, pero restablece stock y precios demo. Para no borrar
// cambios locales en cada reinicio, solo se ejecuta cuando la base está vacía.
async function main() {
  const { rows } = await query('SELECT count(*)::int AS total FROM users');

  if (rows[0].total > 0) {
    console.log(
      `Base de datos ya inicializada (${rows[0].total} usuarios). No se vuelve a sembrar.`,
    );
    return;
  }

  console.log('Base de datos vacía: aplicando seed de desarrollo.');

  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, '..', 'seeds', 'dev.js')],
    { stdio: 'inherit', env: process.env },
  );

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`El seed terminó con código ${result.status}.`);
  }
}

main()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error) => {
    console.error('No se pudo preparar la base de datos:', error.message);
    await pool.end().catch(() => {});
    process.exit(1);
  });
