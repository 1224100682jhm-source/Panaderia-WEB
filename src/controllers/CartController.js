'use strict';

const CartService = require('../services/CartService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { isAppError } = require('../utils/errors');

function flashErrors(req, errors) {
  for (const message of Object.values(errors)) {
    req.flash('error', message);
  }
}

async function show(req, res, next) {
  try {
    const summary = await CartService.get(req.session);

    return res.render('checkout/cart', {
      title: 'Tu carrito',
      summary,
      adminCheckout: req.currentUser?.role === 'administrador',
    });
  } catch (error) {
    return next(error);
  }
}

async function add(req, res, next) {
  const errors = collectErrors(req);
  const returnTo = safeReturnTo(req.body.returnTo, '/carrito');

  if (hasErrors(errors)) {
    flashErrors(req, errors);
    return res.redirect(returnTo);
  }

  try {
    const result = await CartService.add(
      req.session,
      req.body.productId,
      req.body.quantity,
    );

    req.flash(
      'success',
      `Agregaste ${result.added} ${result.added === 1 ? 'unidad' : 'unidades'} de “${result.product.name}” al carrito.`,
    );
    return res.redirect(returnTo);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect(returnTo);
    }

    return next(error);
  }
}

async function update(req, res, next) {
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    flashErrors(req, errors);
    return res.redirect('/carrito');
  }

  try {
    const result = await CartService.update(
      req.session,
      req.params.productId,
      req.body.quantity,
    );

    req.flash(
      'success',
      `Actualizamos la cantidad de “${result.product.name}” a ${result.quantity}.`,
    );
    return res.redirect('/carrito');
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/carrito');
    }

    return next(error);
  }
}

async function remove(req, res, next) {
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    flashErrors(req, errors);
    return res.redirect('/carrito');
  }

  try {
    const result = await CartService.remove(req.session, req.params.productId);

    req.flash(
      result.removed ? 'success' : 'warning',
      result.removed
        ? 'El producto se quitó del carrito.'
        : 'Ese producto ya no estaba en el carrito.',
    );
    return res.redirect('/carrito');
  } catch (error) {
    return next(error);
  }
}

module.exports = { show, add, update, remove };
