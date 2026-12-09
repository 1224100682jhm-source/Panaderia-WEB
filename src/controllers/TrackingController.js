'use strict';

const CheckoutService = require('../services/CheckoutService');
const {
  DELIVERY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
} = require('../utils/orderStatus');

function show(req, res) {
  return res.render('checkout/tracking', {
    title: 'Seguimiento de pedido',
    values: { folio: '' },
    tracking: null,
    formError: null,
  });
}

async function track(req, res, next) {
  const folio = typeof req.body.folio === 'string' ? req.body.folio.trim() : '';
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';

  if (!folio || !token) {
    return res.status(400).render('checkout/tracking', {
      title: 'Seguimiento de pedido',
      values: { folio },
      tracking: null,
      formError: 'Ingresa el folio y el token de consulta de tu pedido.',
    });
  }

  try {
    const result = await CheckoutService.getOrderForViewer(folio, { token });

    if (!result) {
      return res.status(404).render('checkout/tracking', {
        title: 'Seguimiento de pedido',
        values: { folio },
        tracking: null,
        formError: 'No encontramos un pedido con esos datos de consulta.',
      });
    }

    const { order } = result;

    return res.render('checkout/tracking', {
      title: `Seguimiento ${order.folio}`,
      values: { folio },
      tracking: {
        folio: order.folio,
        createdAt: order.createdAt,
        statusLabel: order.statusLabel,
        deliveryTypeLabel: DELIVERY_TYPE_LABELS[order.deliveryType],
        paymentStatusLabel: order.payment
          ? PAYMENT_STATUS_LABELS[order.payment.status] || order.payment.status
          : 'Sin pago registrado',
        paymentMethodLabel: order.payment ? order.payment.methodLabel : '',
        total: order.total,
        ticketUrl: `/ticket/${encodeURIComponent(order.folio)}?token=${encodeURIComponent(result.accessToken)}`,
      },
      formError: null,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { show, track };
