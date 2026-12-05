'use strict';

const { checkConnection } = require('../config/db');
const { timezone, nodeEnv } = require('../config/env');

async function show(req, res) {
  try {
    const database = await checkConnection();
    return res.json({
      status: 'ok',
      environment: nodeEnv,
      timezone,
      database: {
        name: database.database,
        user: database.user,
        serverTime: database.server_time,
      },
    });
  } catch (error) {
    return res.status(503).json({
      status: 'error',
      database: 'unavailable',
      message: error.message,
    });
  }
}

module.exports = { show };
