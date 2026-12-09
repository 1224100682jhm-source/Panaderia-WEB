'use strict';

const OrderService = require('../services/OrderService');

async function show(req, res, next) {
  try {
    const orders = await OrderService.listCustomerOrders(req.currentUser.id);

    return res.render('account/profile', {
      title: 'Mi perfil',
      orders,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { show };
