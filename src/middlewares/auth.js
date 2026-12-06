'use strict';

const { findByIdWithRole } = require('../models/User');
const { session: sessionConfig } = require('../config/env');
const { toPublicUser } = require('../utils/user');
const { renderForbidden } = require('./errors');

function wantsJson(req) {
  return (req.get('accept') || '').includes('application/json');
}

async function loadUser(req, res, next) {
  if (!req.session || !req.session.user) {
    return next();
  }

  try {
    const row = await findByIdWithRole(req.session.user.id);

    if (!row || !row.is_active) {
      return req.session.destroy((error) => {
        if (error) {
          return next(error);
        }

        res.clearCookie(sessionConfig.name, { path: '/' });
        res.locals.currentUser = null;
        res.locals.can = () => false;
        return next();
      });
    }

    const user = toPublicUser(row);
    req.currentUser = user;
    res.locals.currentUser = user;
    res.locals.can = (...roles) => roles.includes(user.role);

    // Mantiene el rol y los datos al día si un administrador los cambia.
    req.session.user = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      roleName: user.roleName,
    };
    req.session.cookie.maxAge = sessionConfig.authenticatedMaxAgeMs;

    return next();
  } catch (error) {
    return next(error);
  }
}

function denyAuthentication(req, res) {
  if (wantsJson(req)) {
    return res.status(401).json({ error: { code: 'AUTH_REQUIRED' } });
  }

  const returnTo = encodeURIComponent(req.originalUrl);
  return res.redirect(`/iniciar-sesion?returnTo=${returnTo}`);
}

function requireAuth(req, res, next) {
  if (req.currentUser) {
    return next();
  }

  return denyAuthentication(req, res);
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.currentUser) {
      return denyAuthentication(req, res);
    }

    if (!roles.includes(req.currentUser.role)) {
      if (wantsJson(req)) {
        return res.status(403).json({ error: { code: 'FORBIDDEN' } });
      }

      return renderForbidden(
        req,
        res,
        'Tu cuenta no tiene permiso para acceder a esta página.',
      );
    }

    return next();
  };
}

module.exports = {
  loadUser,
  requireAuth,
  requireRole,
  wantsJson,
};
