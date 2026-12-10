'use strict';

const CheckoutService = require('../services/CheckoutService');
const CartService = require('../services/CartService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { isAppError } = require('../utils/errors');

function isAdmin(req) {
  return req.currentUser?.role === 'administrador';
}

function checkoutUser(req) {
  return isAdmin(req) ? null : req.currentUser || null;
}

function ensureAdminGuestCheckout(req, res) {
  if (!isAdmin(req) || req.session.checkoutAsGuest === true) {
    return true;
  }

  req.flash(
    'warning',
    'No puedes comprar como administrador. Continúa como invitado desde el carrito.',
  );
  res.redirect('/carrito');
  return false;
}

function viewer(req) {
  return {
    user: req.currentUser || null,
    token: typeof req.query.token === 'string' ? req.query.token : '',
    session: req.session,
  };
}

function renderNotFound(res) {
  return res.status(404).render('errors/404', {
    title: 'Pedido no encontrado',
  });
}

function renderGuestLookupConfirmation(res, data) {
  return res
    .set('Cache-Control', 'no-store')
    .render('checkout/confirmation', {
      title: `Pedido ${data.order.folio}`,
      ...data,
    });
}

function showGuestOrderLookup(req, res) {
  return res.render('checkout/lookup', {
    title: 'Consultar pedido',
  });
}

async function lookupGuestOrder(req, res, next) {
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    req.flash(
      'error',
      'No encontramos un pedido con esos datos. Verifica el folio y el token.',
    );
    return res.redirect('/consultar-pedido');
  }

  try {
    const data = await CheckoutService.getConfirmationData(req.body.folio, {
      user: null,
      token: req.body.token,
      session: null,
    });

    if (!data) {
      req.flash(
        'error',
        'No encontramos un pedido con esos datos. Verifica el folio y el token.',
      );
      return res.redirect('/consultar-pedido');
    }

    return renderGuestLookupConfirmation(res, data);
  } catch (error) {
    return next(error);
  }
}

function paymentValues(body = {}) {
  return {
    metodo: typeof body.metodo === 'string' ? body.metodo : 'transferencia',
    referencia: typeof body.referencia === 'string' ? body.referencia : '',
    terminos: body.terminos === 'on' || body.terminos === 'true' || body.terminos === true,
    submissionId: typeof body.submissionId === 'string' ? body.submissionId : '',
  };
}

function contactValuesFromBody(body = {}) {
  return {
    nombre: typeof body.nombre === 'string' ? body.nombre : '',
    correo: typeof body.correo === 'string' ? body.correo : '',
    telefono: typeof body.telefono === 'string' ? body.telefono : '',
    entrega: body.entrega === 'recogida' ? 'recogida' : 'domicilio',
    calle: typeof body.calle === 'string' ? body.calle : '',
    numeroExterior:
      typeof body.numeroExterior === 'string' ? body.numeroExterior : '',
    numeroInterior:
      typeof body.numeroInterior === 'string' ? body.numeroInterior : '',
    colonia: typeof body.colonia === 'string' ? body.colonia : '',
    codigoPostal:
      typeof body.codigoPostal === 'string' ? body.codigoPostal : '',
    referencias:
      typeof body.referencias === 'string' ? body.referencias : '',
    sucursal:
      body.sucursal !== undefined && body.sucursal !== null
        ? String(body.sucursal)
        : '',
    horario: typeof body.horario === 'string' ? body.horario : '',
    horarioLabel:
      typeof body.horarioLabel === 'string' ? body.horarioLabel : '',
  };
}

async function loadContactScreen(req, { status = 200, errors = {}, values } = {}) {
  const summary = await CartService.get(req.session);

  if (!summary.lines.length) {
    req.flash('error', 'Tu carrito está vacío. Agrega productos antes de continuar.');
    return { redirect: '/carrito' };
  }

  const pickupOptions = await CheckoutService.listPickupOptions();
  const screenValues =
    values ||
    CheckoutService.contactValues(
      req.session,
      checkoutUser(req),
      pickupOptions,
    );

  return {
    render: {
      status,
      view: 'checkout/contact',
      data: {
        title: 'Contacto y entrega',
        summary,
        branches: pickupOptions,
        values: screenValues,
        errors,
      },
    },
  };
}

async function showAccess(req, res, next) {
  try {
    const summary = await CartService.get(req.session);

    if (!summary.lines.length) {
      req.flash('error', 'Tu carrito está vacío. Agrega productos antes de continuar.');
      return res.redirect('/carrito');
    }

    if (isAdmin(req)) {
      if (req.session.checkoutAsGuest === true) {
        return res.redirect('/checkout/contacto');
      }

      req.flash(
        'warning',
        'No puedes comprar como administrador. Continúa como invitado desde el carrito.',
      );
      return res.redirect('/carrito');
    }

    if (req.currentUser) {
      return res.redirect('/checkout/contacto');
    }

    return res.render('checkout/access', {
      title: 'Continuar con tu pedido',
      summary,
    });
  } catch (error) {
    return next(error);
  }
}

async function continueAsGuest(req, res, next) {
  try {
    const summary = await CartService.get(req.session);

    if (!summary.lines.length) {
      req.flash('error', 'Tu carrito está vacío. Agrega productos antes de continuar.');
      return res.redirect('/carrito');
    }

    if (isAdmin(req)) {
      req.session.checkoutAsGuest = true;
      delete req.session.checkout;
    }

    return res.redirect('/checkout/contacto');
  } catch (error) {
    return next(error);
  }
}

async function showContact(req, res, next) {
  if (!ensureAdminGuestCheckout(req, res)) {
    return;
  }

  try {
    const screen = await loadContactScreen(req);

    if (screen.redirect) {
      return res.redirect(screen.redirect);
    }

    return res.status(screen.render.status).render(screen.render.view, screen.render.data);
  } catch (error) {
    return next(error);
  }
}

async function saveContact(req, res, next) {
  if (!ensureAdminGuestCheckout(req, res)) {
    return;
  }

  const errors = collectErrors(req);
  const values = contactValuesFromBody(req.body);

  if (hasErrors(errors)) {
    try {
      const screen = await loadContactScreen(req, {
        status: 400,
        errors,
        values,
      });

      if (screen.redirect) {
        return res.redirect(screen.redirect);
      }

      return res
        .status(screen.render.status)
        .render(screen.render.view, screen.render.data);
    } catch (error) {
      return next(error);
    }
  }

  try {
    await CheckoutService.saveContact(req.session, req.body);
    return res.redirect('/checkout/pago');
  } catch (error) {
    if (
      isAppError(error) &&
      ['INVALID_BRANCH', 'INVALID_PICKUP_TIME'].includes(error.code)
    ) {
      const field = error.code === 'INVALID_BRANCH' ? 'sucursal' : 'horario';
      const screen = await loadContactScreen(req, {
        status: 409,
        errors: { [field]: error.message },
        values,
      });

      if (screen.redirect) {
        return res.redirect(screen.redirect);
      }

      return res
        .status(screen.render.status)
        .render(screen.render.view, screen.render.data);
    }

    return next(error);
  }
}

async function renderPayment(
  req,
  res,
  { status = 200, errors = {}, values = {}, formError = null } = {},
) {
  let context;

  try {
    context = await CheckoutService.paymentContext(
      req.session,
      checkoutUser(req),
    );
  } catch (error) {
    if (
      isAppError(error) &&
      ['EMPTY_CART', 'OUT_OF_STOCK'].includes(error.code)
    ) {
      req.flash('error', error.message);
      return res.redirect('/carrito');
    }

    if (isAppError(error) && error.code === 'CHECKOUT_INCOMPLETE') {
      req.flash('warning', error.message);
      return res.redirect('/checkout/contacto');
    }

    if (
      isAppError(error) &&
      ['INVALID_BRANCH', 'INVALID_PICKUP_TIME'].includes(error.code)
    ) {
      req.flash('warning', error.message);
      return res.redirect('/checkout/contacto');
    }

    throw error;
  }

  return res.status(status).render('checkout/payment', {
    title: 'Pago del pedido',
    ...context,
    errors,
    values: {
      metodo: 'transferencia',
      referencia: '',
      terminos: false,
      submissionId: context.submissionId,
      ...values,
    },
    formError,
  });
}

async function showPayment(req, res, next) {
  if (!ensureAdminGuestCheckout(req, res)) {
    return;
  }

  try {
    return await renderPayment(req, res);
  } catch (error) {
    return next(error);
  }
}

async function createOrder(req, res, next) {
  if (!ensureAdminGuestCheckout(req, res)) {
    return;
  }

  const errors = collectErrors(req);
  const values = paymentValues(req.body);

  if (hasErrors(errors)) {
    try {
      return await renderPayment(req, res, { status: 400, errors, values });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const result = await CheckoutService.createOrder({
      session: req.session,
      user: checkoutUser(req),
      method: req.body.metodo,
      reference: req.body.referencia || '',
      submissionId: req.body.submissionId || '',
    });

    req.flash(
      result.duplicate ? 'success' : 'success',
      result.duplicate
        ? `Tu pedido ${result.folio} ya estaba registrado. No se creó un pedido duplicado.`
        : `Pedido ${result.folio} creado. Revisa tu ticket y conserva el folio.`,
    );

    const tokenQuery = checkoutUser(req)
      ? ''
      : `?token=${encodeURIComponent(result.token)}`;

    if (isAdmin(req)) {
      delete req.session.checkoutAsGuest;
    }

    return res.redirect(
      `/checkout/confirmacion/${encodeURIComponent(result.folio)}${tokenQuery}`,
    );
  } catch (error) {
    if (!isAppError(error)) {
      return next(error);
    }

    if (error.code === 'EMPTY_CART') {
      req.flash('error', error.message);
      return res.redirect('/carrito');
    }

    if (
      ['OUT_OF_STOCK', 'PRODUCT_NOT_FOUND'].includes(error.code)
    ) {
      req.flash('error', error.message);
      return res.redirect('/carrito');
    }

    if (error.code === 'CHECKOUT_INCOMPLETE') {
      req.flash('warning', error.message);
      return res.redirect('/checkout/contacto');
    }

    if (['INVALID_BRANCH', 'INVALID_PICKUP_TIME'].includes(error.code)) {
      req.flash('error', error.message);
      return res.redirect('/checkout/contacto');
    }

    if (
      ['PAYMENT_METHOD_NOT_ALLOWED', 'INVALID_PAYMENT_METHOD'].includes(
        error.code,
      )
    ) {
      try {
        return await renderPayment(req, res, {
          status: error.status || 409,
          values,
          formError: error.message,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

async function showConfirmation(req, res, next) {
  try {
    const data = await CheckoutService.getConfirmationData(
      req.params.folio,
      viewer(req),
    );

    if (!data) {
      return renderNotFound(res);
    }

    return res.render('checkout/confirmation', {
      title: `Pedido ${data.order.folio}`,
      ...data,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  showGuestOrderLookup,
  lookupGuestOrder,
  showAccess,
  continueAsGuest,
  showContact,
  saveContact,
  showPayment,
  createOrder,
  showConfirmation,
};
