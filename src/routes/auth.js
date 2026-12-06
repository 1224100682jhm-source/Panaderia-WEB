'use strict';

const express = require('express');
const AuthController = require('../controllers/AuthController');
const AccountController = require('../controllers/AccountController');
const { requireAuth, requireRole } = require('../middlewares/auth');
const { loginLimiter, registerLimiter } = require('../middlewares/rateLimit');
const { loginRules, registerRules } = require('../validators/auth');

const router = express.Router();

router.get('/iniciar-sesion', AuthController.showLogin);
router.post(
  '/iniciar-sesion',
  loginLimiter,
  loginRules,
  AuthController.login,
);
router.post('/cerrar-sesion', requireAuth, AuthController.logout);

router.get('/crear-cuenta', AuthController.showRegister);
router.post(
  '/crear-cuenta',
  registerLimiter,
  registerRules,
  AuthController.register,
);

router.get('/mi-perfil', requireRole('cliente'), AccountController.show);

module.exports = router;
