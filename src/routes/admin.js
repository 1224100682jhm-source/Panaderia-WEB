'use strict';

const express = require('express');
const AdminDashboardController = require('../controllers/AdminDashboardController');
const AdminUserController = require('../controllers/AdminUserController');
const AdminBranchController = require('../controllers/AdminBranchController');
const { requireRole } = require('../middlewares/auth');
const {
  staffCreateRules,
  staffUpdateRules,
} = require('../validators/users');
const { branchRules } = require('../validators/catalog');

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

router.get('/admin/sucursales', requireRole('administrador'), AdminBranchController.index);
router.post('/admin/sucursales', requireRole('administrador'), branchRules, AdminBranchController.store);
router.post('/admin/sucursales/:id', requireRole('administrador'), branchRules, AdminBranchController.update);
router.post('/admin/sucursales/:id/estado', requireRole('administrador'), AdminBranchController.toggle);
router.post('/admin/sucursales/:id/eliminar', requireRole('administrador'), AdminBranchController.remove);

module.exports = router;
