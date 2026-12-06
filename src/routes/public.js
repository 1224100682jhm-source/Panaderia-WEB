'use strict';

const express = require('express');
const ProductController = require('../controllers/ProductController');
const CategoryController = require('../controllers/CategoryController');
const PromotionController = require('../controllers/PromotionController');
const CartController = require('../controllers/CartController');
const {
  addToCartRules,
  updateCartRules,
  removeCartRules,
} = require('../validators/cart');

const router = express.Router();

// Catálogo público.
router.get('/catalogo', ProductController.index);
router.get('/categorias', CategoryController.index);
router.get('/promociones', PromotionController.index);
router.get('/producto/:id', ProductController.show);

// Carrito público guardado en la sesión PostgreSQL.
router.get('/carrito', CartController.show);
router.post('/carrito/items', addToCartRules, CartController.add);
router.post('/carrito/items/:productId', updateCartRules, CartController.update);
router.post(
  '/carrito/items/:productId/eliminar',
  removeCartRules,
  CartController.remove,
);

module.exports = router;
