'use strict';

const Order = require('../models/Order');
const {
  STATUS_LABELS,
  DELIVERY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} = require('../utils/orderStatus');

async function show(req, res, next) {
  try {
    const orders = await Order.listForUser(req.currentUser.id);

    return res.render('account/profile', {
      title: 'Mi perfil',
      orders: orders.map((order) => ({
        folio: order.folio,
        createdAt: order.created_at,
        deliveryTypeLabel: DELIVERY_TYPE_LABELS[order.delivery_type],
        statusLabel: STATUS_LABELS[order.status] || order.status,
        paymentMethodLabel:
          PAYMENT_METHOD_LABELS[order.payment_method] || 'Sin pago',
        paymentStatusLabel:
          PAYMENT_STATUS_LABELS[order.payment_status] || 'Sin pago registrado',
        itemCount: Number(order.item_count),
        total: Number(order.total),
      })),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { show };
