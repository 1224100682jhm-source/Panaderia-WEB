'use strict';

const CatalogService = require('../services/CatalogService');
const CartService = require('../services/CartService');
const { isAppError } = require('../utils/errors');

async function index(req, res, next) {
  try {
    const data = await CatalogService.listCatalog({
      category: req.query.categoria,
      search: req.query.q,
    });

    return res.render('public/catalog', {
      title: 'Catálogo',
      ...data,
      cartItems: CartService.quantities(req.session),
    });
  } catch (error) {
    return next(error);
  }
}

async function show(req, res, next) {
  try {
    const product = await CatalogService.getProduct(req.params.id);
    const cartItems = CartService.quantities(req.session);

    return res.render('public/product-detail', {
      title: product.name,
      product,
      cartQuantity: cartItems[product.id] || 0,
    });
  } catch (error) {
    if (isAppError(error) && error.status === 404) {
      return res.status(404).render('errors/404', {
        title: 'Producto no encontrado',
        message: error.message,
      });
    }

    return next(error);
  }
}

module.exports = { index, show };
