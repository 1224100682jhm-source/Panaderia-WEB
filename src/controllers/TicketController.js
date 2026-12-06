'use strict';

const CheckoutService = require('../services/CheckoutService');

async function show(req, res, next) {
  try {
    const data = await CheckoutService.getTicketData(req.params.folio, {
      user: req.currentUser || null,
      token: typeof req.query.token === 'string' ? req.query.token : '',
      session: req.session,
    });

    if (!data) {
      return res.status(404).render('errors/404', {
        title: 'Ticket no encontrado',
      });
    }

    return res.render('checkout/ticket', {
      title: `Ticket ${data.order.folio}`,
      ...data,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { show };
