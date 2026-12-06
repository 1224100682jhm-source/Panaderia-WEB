'use strict';

const { body } = require('express-validator');
const {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
} = require('../utils/normalize');

const loginRules = [
  body('email')
    .exists({ checkFalsy: true })
    .withMessage('Ingresa tu correo electrónico.')
    .bail()
    .customSanitizer(normalizeEmail)
    .isLength({ min: 5, max: 254 })
    .withMessage('El correo debe tener entre 5 y 254 caracteres.')
    .bail()
    .isEmail()
    .withMessage('Ingresa un correo electrónico válido.'),
  body('password')
    .exists({ checkFalsy: true })
    .withMessage('Ingresa tu contraseña.')
    .bail()
    .isLength({ min: 8, max: 72 })
    .withMessage('La contraseña debe tener entre 8 y 72 caracteres.'),
  body('returnTo').optional({ values: 'falsy' }).isString(),
];

const registerRules = [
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
  body('password')
    .exists({ checkFalsy: true })
    .withMessage('La contraseña es obligatoria.')
    .bail()
    .isLength({ min: 8, max: 72 })
    .withMessage('La contraseña debe tener al menos 8 caracteres.'),
  body('password_confirm')
    .exists({ checkFalsy: true })
    .withMessage('Confirma tu contraseña.')
    .bail()
    .custom((value, { req }) => value === req.body.password)
    .withMessage('Las contraseñas no coinciden.'),
];

module.exports = { loginRules, registerRules };
