'use strict';

const CatalogService = require('../services/CatalogService');
const CartService = require('../services/CartService');

async function index(req, res, next) {
  try {
    const data = await CatalogService.listProducts({
      category: req.query.categoria,
      search: req.query.q,
    });

    return res.render('public/categories', {
      title: 'Categorías',
      ...data,
      cartItems: CartService.quantities(req.session),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { index };
