'use strict';

const express = require('express');
const HomeController = require('../controllers/HomeController');
const HealthController = require('../controllers/HealthController');
const publicRoutes = require('./public');
const authRoutes = require('./auth');
const adminRoutes = require('./admin');
const { renderForbidden } = require('../middlewares/errors');

const router = express.Router();

router.get('/', HomeController.index);
router.get('/health', HealthController.show);
router.get('/403', (req, res) => renderForbidden(req, res));

router.use(publicRoutes);
router.use(authRoutes);
router.use(adminRoutes);

module.exports = router;
