'use strict';

const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({
  path: path.resolve(__dirname, '..', '..', '.env'),
  quiet: true,
});

function integer(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || 'development';

const db = {
  host: process.env.DB_HOST || 'db',
  port: integer(process.env.DB_PORT, 5432),
  database: process.env.POSTGRES_DB || 'panaderia_dev',
  user: process.env.POSTGRES_USER || 'panaderia_dev',
  password: process.env.POSTGRES_PASSWORD || 'panaderia_dev_only',
};

const databaseUrl =
  process.env.DATABASE_URL ||
  `postgres://${encodeURIComponent(db.user)}:${encodeURIComponent(db.password)}@${db.host}:${db.port}/${encodeURIComponent(db.database)}`;

module.exports = {
  nodeEnv,
  isDevelopment: nodeEnv === 'development',
  isProduction: nodeEnv === 'production',
  port: integer(process.env.PORT, 3000),
  timezone: process.env.TZ || 'America/Mexico_City',
  db,
  databaseUrl,
  session: {
    name: 'panaderia.sid',
    secret: process.env.SESSION_SECRET || 'local_dev_session_secret',
    // Invitado/carrito: 7 días. Autenticado: 8 horas.
    maxAgeMs: 7 * 24 * 60 * 60 * 1000,
    authenticatedMaxAgeMs: 8 * 60 * 60 * 1000,
  },
  seed: {
    adminEmail: (process.env.ADMIN_EMAIL || 'admin@panaderia.local').trim().toLowerCase(),
    adminPassword: process.env.ADMIN_PASSWORD || 'panaderia_dev_only',
    demoUserPassword: process.env.DEMO_USER_PASSWORD || 'panaderia_dev_only',
  },
};
