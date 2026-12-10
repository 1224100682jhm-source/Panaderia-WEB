'use strict';

const { body } = require('express-validator');
const { collapseSpaces } = require('../utils/normalize');

function toNumber(value) {
  if (typeof value === 'number') {
    return value;
  }

  const text = String(value ?? '').trim().replace(',', '.');
  return text === '' ? Number.NaN : Number(text);
}

function toBoolean(value) {
  return (
    value === true ||
    value === 'true' ||
    value === 'on' ||
    value === '1'
  );
}

const productRules = [
  body('sku')
    .exists({ checkFalsy: true })
    .withMessage('El SKU es obligatorio.')
    .bail()
    .customSanitizer((value) => String(value).trim().toUpperCase())
    .isLength({ min: 2, max: 32 })
    .withMessage('El SKU debe tener entre 2 y 32 caracteres.')
    .matches(/^[A-Z0-9][A-Z0-9-]*$/)
    .withMessage('El SKU solo admite letras, números y guiones.'),
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre del producto es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 150 })
    .withMessage('El nombre debe tener entre 2 y 150 caracteres.'),
  body('description')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 1000 })
    .withMessage('La descripción no debe superar 1000 caracteres.'),
  body('categoryId')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona una categoría.')
    .bail()
    .customSanitizer(toNumber)
    .isInt({ min: 1 })
    .withMessage('Selecciona una categoría válida.'),
  body('basePrice')
    .exists({ checkFalsy: true })
    .withMessage('Indica el precio base.')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 999999.99 })
    .withMessage('El precio debe ser un número entre 0 y 999999.99.'),
  body('discountPercent')
    .exists({ checkFalsy: true })
    .withMessage('Indica el descuento del producto (puede ser 0).')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 100 })
    .withMessage('El descuento debe estar entre 0 y 100 %.'),
  body('stock')
    .exists({ checkFalsy: true })
    .withMessage('Indica las existencias.')
    .bail()
    .customSanitizer(toNumber)
    .isInt({ min: 0, max: 1000000 })
    .withMessage('Las existencias deben ser un entero entre 0 y 1000000.'),
  body('minStock')
    .exists({ checkFalsy: true })
    .withMessage('Indica el mínimo de existencias.')
    .bail()
    .customSanitizer(toNumber)
    .isInt({ min: 0, max: 1000000 })
    .withMessage('El mínimo debe ser un entero entre 0 y 1000000.'),
  body('imageUrl')
    .optional({ values: 'falsy' })
    .customSanitizer((value) => String(value).trim())
    .isLength({ max: 500 })
    .withMessage('La URL de la imagen no debe superar 500 caracteres.')
    .bail()
    .matches(/^(https?:\/\/\S+|\/\S*)$/)
    .withMessage('La imagen debe ser una URL http(s) o una ruta que empiece por /.'),
  body('isSeasonal')
    .optional({ values: 'undefined' })
    .customSanitizer(toBoolean),
];

const categoryRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre de la categoría es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 80 })
    .withMessage('El nombre debe tener entre 2 y 80 caracteres.'),
  body('description')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 500 })
    .withMessage('La descripción no debe superar 500 caracteres.'),
];

const branchRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre de la sucursal es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 120 })
    .withMessage('El nombre debe tener entre 2 y 120 caracteres.'),
  body('address')
    .exists({ checkFalsy: true })
    .withMessage('La dirección es obligatoria.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 5, max: 200 })
    .withMessage('La dirección debe tener entre 5 y 200 caracteres.'),
  body('phone')
    .optional({ values: 'falsy' })
    .customSanitizer((value) => String(value).replace(/\D/g, ''))
    .isLength({ min: 8, max: 15 })
    .withMessage('El teléfono debe tener entre 8 y 15 dígitos.'),
];

const priceRules = [
  body('basePrice')
    .exists({ checkFalsy: true })
    .withMessage('Indica el precio base.')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 999999.99 })
    .withMessage('El precio debe ser un número entre 0 y 999999.99.'),
  body('discountPercent')
    .exists({ checkFalsy: true })
    .withMessage('Indica el descuento (puede ser 0).')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 100 })
    .withMessage('El descuento debe estar entre 0 y 100 %.'),
];

const promotionRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre de la promoción es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 3, max: 120 })
    .withMessage('El nombre debe tener entre 3 y 120 caracteres.'),
  body('description')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 500 })
    .withMessage('La descripción no debe superar 500 caracteres.'),
  body('discountPercent')
    .exists({ checkFalsy: true })
    .withMessage('Indica el descuento (puede ser 0).')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 100 })
    .withMessage('El descuento debe estar entre 0 y 100 %.'),
  body('startsAt')
    .exists({ checkFalsy: true })
    .withMessage('Indica la fecha de inicio.')
    .bail()
    .matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Indica una fecha y hora de inicio válidas.'),
  body('endsAt')
    .exists({ checkFalsy: true })
    .withMessage('Indica la fecha de fin.')
    .bail()
    .matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/)
    .withMessage('Indica una fecha y hora de fin válidas.'),
  body('targetType')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona el tipo de objetivo.')
    .bail()
    .isIn(['producto', 'categoria'])
    .withMessage('Selecciona producto o categoría.'),
  body('targetProductId')
    .custom((value, { req }) => {
      if (req.body.targetType !== 'producto') {
        return true;
      }
      const id = Number(value);
      return Number.isInteger(id) && id > 0;
    })
    .withMessage('Selecciona el producto de la promoción.'),
  body('targetCategoryId')
    .custom((value, { req }) => {
      if (req.body.targetType !== 'categoria') {
        return true;
      }
      const id = Number(value);
      return Number.isInteger(id) && id > 0;
    })
    .withMessage('Selecciona la categoría de la promoción.'),
];

const ingredientCommonRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre de la materia prima es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 100 })
    .withMessage('El nombre debe tener entre 2 y 100 caracteres.'),
  body('unit')
    .exists({ checkFalsy: true })
    .withMessage('Indica la unidad (kg, g, L, ml o pieza).')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 1, max: 10 })
    .withMessage('La unidad debe tener entre 1 y 10 caracteres.'),
  body('minQuantity')
    .exists({ checkFalsy: true })
    .withMessage('Indica el mínimo (puede ser 0).')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 999999999 })
    .withMessage('El mínimo debe ser un número mayor o igual a cero.'),
];

const ingredientCreateRules = [
  ...ingredientCommonRules,
  body('quantity')
    .exists({ checkFalsy: true })
    .withMessage('Indica la cantidad inicial (puede ser 0).')
    .bail()
    .customSanitizer(toNumber)
    .isFloat({ min: 0, max: 999999999 })
    .withMessage('La cantidad inicial debe ser un número mayor o igual a cero.'),
];

const ingredientUpdateRules = ingredientCommonRules;

const movementRules = [
  body('ingredientId')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona una materia prima.')
    .bail()
    .customSanitizer(toNumber)
    .isInt({ min: 1 })
    .withMessage('Selecciona una materia prima válida.'),
  body('type')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona el tipo de movimiento.')
    .bail()
    .isIn(['entrada', 'salida', 'merma', 'ajuste'])
    .withMessage('Selecciona un tipo de movimiento válido.'),
  body('quantity')
    .exists({ values: 'undefined' })
    .withMessage('Indica la cantidad.')
    .bail()
    .customSanitizer(toNumber)
    .custom((value, { req }) => {
      if (!Number.isFinite(value) || value < 0 || value > 999999999) {
        return false;
      }

      return req.body.type === 'ajuste' ? true : value > 0;
    })
    .withMessage(
      'La cantidad debe ser mayor a cero (en un ajuste puede ser cero o más).',
    ),
  body('reason')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 200 })
    .withMessage('El motivo no debe superar 200 caracteres.'),
];

module.exports = {
  productRules,
  categoryRules,
  branchRules,
  priceRules,
  promotionRules,
  ingredientCreateRules,
  ingredientUpdateRules,
  movementRules,
};
