'use strict';

const express = require('express');
const AdminProductController = require('../controllers/AdminProductController');
const AdminCategoryController = require('../controllers/AdminCategoryController');
const AdminPriceController = require('../controllers/AdminPriceController');
const AdminPromotionController = require('../controllers/AdminPromotionController');
const AdminInventoryController = require('../controllers/AdminInventoryController');
const { requireRole } = require('../middlewares/auth');
const {
  productRules,
  categoryRules,
  priceRules,
  promotionRules,
  ingredientCreateRules,
  ingredientUpdateRules,
  movementRules,
} = require('../validators/catalog');

const router = express.Router();
const adminOnly = requireRole('administrador');

// Productos
router.get('/admin/productos', adminOnly, AdminProductController.index);
router.post(
  '/admin/productos',
  adminOnly,
  productRules,
  AdminProductController.store,
);
router.post(
  '/admin/productos/:id',
  adminOnly,
  productRules,
  AdminProductController.update,
);
router.post(
  '/admin/productos/:id/estado',
  adminOnly,
  AdminProductController.toggle,
);

// Categorías
router.get('/admin/categorias', adminOnly, AdminCategoryController.index);
router.post(
  '/admin/categorias',
  adminOnly,
  categoryRules,
  AdminCategoryController.store,
);
router.post(
  '/admin/categorias/:id',
  adminOnly,
  categoryRules,
  AdminCategoryController.update,
);
router.post(
  '/admin/categorias/:id/estado',
  adminOnly,
  AdminCategoryController.toggle,
);

// Precios
router.get('/admin/precios', adminOnly, AdminPriceController.index);
router.post(
  '/admin/precios/:id',
  adminOnly,
  priceRules,
  AdminPriceController.update,
);

// Promociones
router.get('/admin/promociones', adminOnly, AdminPromotionController.index);
router.post(
  '/admin/promociones',
  adminOnly,
  promotionRules,
  AdminPromotionController.store,
);
router.post(
  '/admin/promociones/:id',
  adminOnly,
  promotionRules,
  AdminPromotionController.update,
);
router.post(
  '/admin/promociones/:id/estado',
  adminOnly,
  AdminPromotionController.toggle,
);

// Inventario de materias primas
router.get('/admin/inventario', adminOnly, AdminInventoryController.index);
router.post(
  '/admin/inventario',
  adminOnly,
  ingredientCreateRules,
  AdminInventoryController.storeIngredient,
);
// Debe declararse antes de /admin/inventario/:id para que "movimientos" no se
// interprete como el identificador de una materia prima.
router.post(
  '/admin/inventario/movimientos',
  adminOnly,
  movementRules,
  AdminInventoryController.registerMovement,
);
router.post(
  '/admin/inventario/:id',
  adminOnly,
  ingredientUpdateRules,
  AdminInventoryController.updateIngredient,
);
router.post(
  '/admin/inventario/:id/estado',
  adminOnly,
  AdminInventoryController.toggleIngredient,
);

module.exports = router;
