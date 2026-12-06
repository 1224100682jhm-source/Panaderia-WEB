'use strict';

const express = require('express');
const AdminDashboardController = require('../controllers/AdminDashboardController');
const AdminUserController = require('../controllers/AdminUserController');
const { requireRole } = require('../middlewares/auth');
const {
  staffCreateRules,
  staffUpdateRules,
} = require('../validators/users');

const router = express.Router();

router.get(
  '/admin',
  requireRole('administrador'),
  AdminDashboardController.index,
);

router.get(
  '/admin/personal',
  requireRole('administrador'),
  AdminUserController.index,
);
router.post(
  '/admin/personal',
  requireRole('administrador'),
  staffCreateRules,
  AdminUserController.store,
);
router.post(
  '/admin/personal/:id',
  requireRole('administrador'),
  staffUpdateRules,
  AdminUserController.update,
);
router.post(
  '/admin/personal/:id/estado',
  requireRole('administrador'),
  AdminUserController.toggle,
);

module.exports = router;
