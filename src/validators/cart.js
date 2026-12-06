'use strict';

const { body, param } = require('express-validator');
const { safeReturnTo } = require('../utils/normalize');

function toNumber(value) {
  if (typeof value === 'number') {
    return value;
  }

  const text = String(value ?? '').trim();
  return text === '' ? Number.NaN : Number(text);
}

const quantityRules = body('quantity')
  .exists({ values: 'undefined' })
  .withMessage('Indica la cantidad.')
  .bail()
  .customSanitizer(toNumber)
  .isInt({ min: 1, max: 9999 })
  .withMessage('La cantidad debe ser un número entero entre 1 y 9999.');

const productIdParamRules = param('productId')
  .exists({ checkFalsy: true })
  .withMessage('Selecciona un producto.')
  .bail()
  .customSanitizer(toNumber)
  .isInt({ min: 1 })
  .withMessage('Selecciona un producto válido.');

const addToCartRules = [
  body('productId')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona un producto.')
    .bail()
    .customSanitizer(toNumber)
    .isInt({ min: 1 })
    .withMessage('Selecciona un producto válido.'),
  quantityRules,
  body('returnTo').optional({ values: 'falsy' }).isString(),
];

const updateCartRules = [productIdParamRules, quantityRules];

const removeCartRules = [productIdParamRules];

module.exports = {
  addToCartRules,
  updateCartRules,
  removeCartRules,
};
