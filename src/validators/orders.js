'use strict';

const { body } = require('express-validator');
const { ORDER_STATUSES } = require('../utils/orderStatus');

const orderTransitionRules = [
  body('estado')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona el nuevo estado del pedido.')
    .bail()
    .isIn(ORDER_STATUSES)
    .withMessage('Selecciona un estado de pedido válido.'),
];

const orderCourierRules = [
  body('repartidorId')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona un repartidor.')
    .bail()
    .toInt()
    .isInt({ min: 1 })
    .withMessage('Selecciona un repartidor válido.'),
];

module.exports = {
  orderTransitionRules,
  orderCourierRules,
};
