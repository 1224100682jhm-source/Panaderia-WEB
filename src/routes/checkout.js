'use strict';

const express = require('express');
const CheckoutController = require('../controllers/CheckoutController');
const TicketController = require('../controllers/TicketController');
const {
  checkoutContactRules,
  checkoutPaymentRules,
  guestOrderLookupRules,
} = require('../validators/checkout');
const {
  checkoutLimiter,
  guestOrderLookupLimiter,
} = require('../middlewares/rateLimit');

const router = express.Router();

router.get('/consultar-pedido', CheckoutController.showGuestOrderLookup);
router.post(
  '/consultar-pedido',
  guestOrderLookupLimiter,
  guestOrderLookupRules,
  CheckoutController.lookupGuestOrder,
);

router.get('/checkout/acceso', CheckoutController.showAccess);
router.post('/checkout/acceso/invitado', CheckoutController.continueAsGuest);

router.get('/checkout/contacto', CheckoutController.showContact);
router.post(
  '/checkout/contacto',
  checkoutContactRules,
  CheckoutController.saveContact,
);

router.get('/checkout/pago', CheckoutController.showPayment);
router.post(
  '/checkout/pago',
  checkoutLimiter,
  checkoutPaymentRules,
  CheckoutController.createOrder,
);

router.get(
  '/checkout/confirmacion/:folio',
  CheckoutController.showConfirmation,
);
router.get('/ticket/:folio', TicketController.show);

module.exports = router;
