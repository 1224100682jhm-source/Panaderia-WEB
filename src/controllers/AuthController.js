'use strict';

const AuthService = require('../services/AuthService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const {
  establishUserSession,
  destroyUserSession,
} = require('../utils/session');
const { isAppError } = require('../utils/errors');

const INVALID_CREDENTIALS = 'Correo o contraseña incorrectos.';

function formValues(body) {
  return {
    email: typeof body.email === 'string' ? body.email : '',
    name: typeof body.name === 'string' ? body.name : '',
    phone: typeof body.phone === 'string' ? body.phone : '',
  };
}

function destinationFor(user, returnTo) {
  if (user.role === 'administrador') {
    // El administrador siempre entra al panel; si venía de una ruta interna
    // concreta se respeta esa ruta para no perder el contexto.
    return returnTo.startsWith('/admin') ? returnTo : '/admin';
  }

  return returnTo;
}

function showLogin(req, res) {
  if (req.currentUser) {
    return res.redirect(
      req.currentUser.role === 'administrador' ? '/admin' : '/',
    );
  }

  return res.render('auth/login', {
    title: 'Iniciar sesión',
    errors: {},
    values: { email: '' },
    authError: null,
    returnTo: safeReturnTo(req.query.returnTo, '/'),
  });
}

async function login(req, res, next) {
  const errors = collectErrors(req);
  const values = formValues(req.body);
  const returnTo = safeReturnTo(req.body.returnTo, '/');

  if (hasErrors(errors)) {
    return res.status(400).render('auth/login', {
      title: 'Iniciar sesión',
      errors,
      values,
      authError: null,
      returnTo,
    });
  }

  try {
    const user = await AuthService.authenticate({
      email: req.body.email,
      password: req.body.password,
    });

    await establishUserSession(req, user);
    return res.redirect(destinationFor(user, returnTo));
  } catch (error) {
    if (
      isAppError(error) &&
      ['INVALID_CREDENTIALS', 'INACTIVE_USER'].includes(error.code)
    ) {
      return res.status(401).render('auth/login', {
        title: 'Iniciar sesión',
        errors: {},
        values,
        authError: INVALID_CREDENTIALS,
        returnTo,
      });
    }

    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    await destroyUserSession(req, res);
    return res.redirect('/');
  } catch (error) {
    return next(error);
  }
}

function showRegister(req, res) {
  if (req.currentUser) {
    return res.redirect('/');
  }

  return res.render('auth/register', {
    title: 'Crear cuenta',
    errors: {},
    values: { name: '', email: '', phone: '' },
    formError: null,
  });
}

async function register(req, res, next) {
  const errors = collectErrors(req);
  const values = formValues(req.body);

  if (hasErrors(errors)) {
    return res.status(400).render('auth/register', {
      title: 'Crear cuenta',
      errors,
      values,
      formError: null,
    });
  }

  try {
    const user = await AuthService.register({
      fullName: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      password: req.body.password,
    });

    await establishUserSession(req, user);
    req.flash('success', 'Tu cuenta se creó correctamente. Bienvenido a Dulces Delicias.');
    return res.redirect('/mi-perfil');
  } catch (error) {
    if (isAppError(error) && error.code === 'EMAIL_TAKEN') {
      return res.status(409).render('auth/register', {
        title: 'Crear cuenta',
        errors: { email: error.message },
        values,
        formError: null,
      });
    }

    return next(error);
  }
}

module.exports = {
  showLogin,
  login,
  logout,
  showRegister,
  register,
};
