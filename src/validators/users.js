'use strict';

const { body } = require('express-validator');
const {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
} = require('../utils/normalize');
const { STAFF_ROLE_SLUGS } = require('../utils/permissions');

const commonRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('El nombre es obligatorio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 2, max: 100 })
    .withMessage('El nombre debe tener entre 2 y 100 caracteres.'),
  body('email')
    .exists({ checkFalsy: true })
    .withMessage('El correo es obligatorio.')
    .bail()
    .customSanitizer(normalizeEmail)
    .isLength({ min: 5, max: 254 })
    .withMessage('El correo debe tener entre 5 y 254 caracteres.')
    .bail()
    .isEmail()
    .withMessage('Ingresa un correo electrónico válido.'),
  body('phone')
    .exists({ checkFalsy: true })
    .withMessage('El teléfono es obligatorio.')
    .bail()
    .customSanitizer(normalizePhone)
    .matches(/^\d{8,15}$/)
    .withMessage('El teléfono debe tener entre 8 y 15 dígitos.'),
  body('role')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona un rol.')
    .bail()
    .isIn(STAFF_ROLE_SLUGS)
    .withMessage('El rol seleccionado no es válido para cuentas del personal.'),
];

const staffCreateRules = [
  ...commonRules,
  body('password')
    .exists({ checkFalsy: true })
    .withMessage('La contraseña temporal es obligatoria.')
    .bail()
    .isLength({ min: 8, max: 72 })
    .withMessage('La contraseña debe tener al menos 8 caracteres.'),
];

const staffUpdateRules = [
  ...commonRules,
  body('password')
    .optional({ values: 'falsy' })
    .isLength({ min: 8, max: 72 })
    .withMessage('La nueva contraseña debe tener al menos 8 caracteres.'),
];

module.exports = { staffCreateRules, staffUpdateRules };
