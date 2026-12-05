'use strict';

const express = require('express');
const HomeController = require('../controllers/HomeController');
const HealthController = require('../controllers/HealthController');

const router = express.Router();

router.get('/', HomeController.index);
router.get('/health', HealthController.show);

module.exports = router;
