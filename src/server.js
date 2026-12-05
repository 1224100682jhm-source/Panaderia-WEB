'use strict';

const app = require('./app');
const env = require('./config/env');
const { waitForConnection, closePool } = require('./config/db');

async function start() {
  await waitForConnection();

  const server = app.listen(env.port, () => {
    console.log(
      `Panadería Web escuchando en el puerto ${env.port} (${env.nodeEnv}, ${env.timezone})`,
    );
  });

  async function shutdown(signal) {
    console.log(`Recibida señal ${signal}; cerrando servidor.`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch(async (error) => {
  console.error('No se pudo iniciar la aplicación:', error.message);
  await closePool();
  process.exit(1);
});
