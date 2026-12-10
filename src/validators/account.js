'use strict';

const { body } = require('express-validator');
const { collapseSpaces, normalizePhone } = require('../utils/normalize');

const profileUpdateRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 100 })
    .withMessage('El nombre debe tener entre 2 y 100 caracteres.'),
  body('phone')
    .exists({ checkFalsy: true })
    .withMessage('El teléfono es obligatorio.')
    .bail()
    .customSanitizer(normalizePhone)
    .matches(/^\d{8,15}$/)
    .withMessage('El teléfono debe tener entre 8 y 15 dígitos.'),
];

module.exports = { profileUpdateRules };
