'use strict';

const express = require('express');
const HomeController = require('../controllers/HomeController');
const HealthController = require('../controllers/HealthController');
const publicRoutes = require('./public');
const authRoutes = require('./auth');
const checkoutRoutes = require('./checkout');
const adminRoutes = require('./admin');
const adminOrderRoutes = require('./admin-orders');
const adminCatalogRoutes = require('./admin-catalog');
const { renderForbidden } = require('../middlewares/errors');

const router = express.Router();

router.get('/', HomeController.index);
router.get('/index.html', (req, res) => res.redirect('/'));
router.get('/health', HealthController.show);
router.get('/403', (req, res) => renderForbidden(req, res));

router.use(publicRoutes);
router.use(authRoutes);
router.use(checkoutRoutes);
router.use(adminRoutes);
router.use(adminOrderRoutes);
router.use(adminCatalogRoutes);

module.exports = router;
