'use strict';

const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool } = require('./db');
const { isProduction, session: sessionConfig } = require('./env');

function createSessionMiddleware() {
  return session({
    name: sessionConfig.name,
    secret: sessionConfig.secret,
    store: new PgSession({
      pool,
      tableName: 'session',
      createTableIfMissing: false,
      pruneSessionInterval: 15 * 60,
    }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      maxAge: sessionConfig.maxAgeMs,
    },
  });
}

module.exports = { createSessionMiddleware };
