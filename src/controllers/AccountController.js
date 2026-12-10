'use strict';

const OrderService = require('../services/OrderService');
const UserService = require('../services/UserService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { isAppError } = require('../utils/errors');

function formValues(user, body = {}) {
  return {
    name: typeof body.name === 'string' ? body.name : user.fullName,
    email: user.email,
    phone: typeof body.phone === 'string' ? body.phone : user.phone,
  };
}

async function renderProfile(req, res, {
  values,
  errors = {},
  formError = null,
  status = 200,
}) {
  const orders = await OrderService.listCustomerOrders(req.currentUser.id);

  return res.status(status).render('account/profile', {
    title: 'Mi perfil',
    orders,
    values,
    errors,
    formError,
  });
}

async function show(req, res, next) {
  try {
    return await renderProfile(req, res, {
      values: formValues(req.currentUser),
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  const values = formValues(req.currentUser, req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderProfile(req, res, {
        values,
        errors,
        status: 400,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    await UserService.updateOwnProfile({
      id: req.currentUser.id,
      fullName: req.body.name,
      phone: req.body.phone,
    });

    req.flash('success', 'Tus datos de perfil se actualizaron.');
    return res.redirect('/mi-perfil');
  } catch (error) {
    if (isAppError(error)) {
      try {
        return await renderProfile(req, res, {
          values,
          formError: error.message,
          status: error.status,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

module.exports = { show, update };
