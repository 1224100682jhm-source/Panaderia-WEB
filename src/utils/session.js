'use strict';

const { session: sessionConfig } = require('../config/env');

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function establishUserSession(req, user) {
  const cart = req.session && req.session.cart;

  // Evita fijación de sesión: se regenera el identificador al autenticar.
  await regenerateSession(req);

  if (cart) {
    req.session.cart = cart;
  }

  req.session.user = {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    roleName: user.roleName,
  };
  req.session.cookie.maxAge = sessionConfig.authenticatedMaxAgeMs;

  await saveSession(req);
}

async function destroyUserSession(req, res) {
  await destroySession(req);
  res.clearCookie(sessionConfig.name, { path: '/' });
}

module.exports = {
  establishUserSession,
  destroyUserSession,
};
