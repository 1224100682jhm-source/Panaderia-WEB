'use strict';

const path = require('node:path');
const { databaseUrl } = require('../src/config/env');
const { waitForConnection, closePool } = require('../src/config/db');

const direction = process.argv[2] === 'down' ? 'down' : 'up';
const countArgument = process.argv[3];
const count = countArgument ? Number.parseInt(countArgument, 10) : undefined;

async function main() {
  await waitForConnection();
  await closePool();

  const { runner } = await import('node-pg-migrate');

  const result = await runner({
    databaseUrl,
    dir: path.resolve(__dirname, '..', 'migrations'),
    direction,
    migrationsTable: 'pgmigrations',
    count: direction === 'down' ? (Number.isInteger(count) ? count : 1) : count,
    singleTransaction: true,
    verbose: true,
  });

  if (result.length === 0) {
    console.log('No hay migraciones pendientes.');
    return;
  }

  console.log(
    `${result.length} migración(es) aplicada(s) en dirección ${direction}.`,
  );
}

main().catch((error) => {
  console.error('Error al ejecutar migraciones:', error.message);
  process.exit(1);
});
