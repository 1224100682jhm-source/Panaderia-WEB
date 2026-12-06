'use strict';

const express = require('express');
const AdminOrderController = require('../controllers/AdminOrderController');
const { requireRole } = require('../middlewares/auth');
const { STAFF_ROLE_SLUGS } = require('../utils/permissions');
const {
  orderTransitionRules,
  orderCourierRules,
} = require('../validators/orders');

const router = express.Router();

router.get(
  '/admin/pedidos',
  requireRole(...STAFF_ROLE_SLUGS),
  AdminOrderController.index,
);
router.get(
  '/admin/pedidos/:folio',
  requireRole(...STAFF_ROLE_SLUGS),
  AdminOrderController.show,
);
router.post(
  '/admin/pedidos/:folio/estado',
  requireRole(...STAFF_ROLE_SLUGS),
  orderTransitionRules,
  AdminOrderController.transition,
);
router.post(
  '/admin/pedidos/:folio/pago/validar',
  requireRole('empleado', 'administrador'),
  AdminOrderController.validatePayment,
);
router.post(
  '/admin/pedidos/:folio/pago/rechazar',
  requireRole('empleado', 'administrador'),
  AdminOrderController.rejectPayment,
);
router.post(
  '/admin/pedidos/:folio/repartidor',
  requireRole('empleado', 'administrador'),
  orderCourierRules,
  AdminOrderController.assignCourier,
);

module.exports = router;
