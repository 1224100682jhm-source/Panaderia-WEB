'use strict';

const { body } = require('express-validator');
const {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
} = require('../utils/normalize');

const isHomeDelivery = (value, { req }) => req.body.entrega === 'domicilio';
const isPickup = (value, { req }) => req.body.entrega === 'recogida';

const checkoutContactRules = [
  body('nombre')
    .exists({ checkFalsy: true })
    .withMessage('Escribe el nombre de quien recibe el pedido.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 3, max: 120 })
    .withMessage('El nombre debe tener entre 3 y 120 caracteres.'),
  body('correo')
    .exists({ checkFalsy: true })
    .withMessage('Escribe un correo electrónico.')
    .bail()
    .customSanitizer(normalizeEmail)
    .isEmail()
    .withMessage('Ingresa un correo electrónico válido.')
    .bail()
    .isLength({ max: 254 })
    .withMessage('El correo no puede superar 254 caracteres.'),
  body('telefono')
    .exists({ checkFalsy: true })
    .withMessage('Escribe un teléfono de contacto.')
    .bail()
    .customSanitizer(normalizePhone)
    .isLength({ min: 10, max: 15 })
    .withMessage('El teléfono debe tener entre 10 y 15 dígitos.')
    .bail()
    .isNumeric()
    .withMessage('El teléfono solo debe contener números.'),
  body('entrega')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona cómo quieres recibir tu pedido.')
    .bail()
    .isIn(['domicilio', 'recogida'])
    .withMessage('Selecciona envío a domicilio o recogida en sucursal.'),
  body('calle')
    .if(isHomeDelivery)
    .exists({ checkFalsy: true })
    .withMessage('La calle es obligatoria para envío a domicilio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 3, max: 120 })
    .withMessage('La calle debe tener entre 3 y 120 caracteres.'),
  body('numeroExterior')
    .if(isHomeDelivery)
    .exists({ checkFalsy: true })
    .withMessage('El número exterior es obligatorio para envío a domicilio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 1, max: 20 })
    .withMessage('El número exterior debe tener entre 1 y 20 caracteres.'),
  body('numeroInterior')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 20 })
    .withMessage('El número interior no puede superar 20 caracteres.'),
  body('colonia')
    .if(isHomeDelivery)
    .exists({ checkFalsy: true })
    .withMessage('La colonia es obligatoria para envío a domicilio.')
    .bail()
    .customSanitizer(collapseSpaces)
    .isLength({ min: 3, max: 100 })
    .withMessage('La colonia debe tener entre 3 y 100 caracteres.'),
  body('codigoPostal')
    .if(isHomeDelivery)
    .exists({ checkFalsy: true })
    .withMessage('El código postal es obligatorio para envío a domicilio.')
    .bail()
    .customSanitizer((value) => String(value ?? '').trim())
    .matches(/^\d{5}$/)
    .withMessage('El código postal debe tener 5 dígitos.'),
  body('referencias')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 300 })
    .withMessage('Las referencias no pueden superar 300 caracteres.'),
  body('sucursal')
    .if(isPickup)
    .exists({ checkFalsy: true })
    .withMessage('Selecciona una sucursal para recoger tu pedido.')
    .bail()
    .toInt()
    .isInt({ min: 1 })
    .withMessage('Selecciona una sucursal válida.'),
  body('horario')
    .if(isPickup)
    .exists({ checkFalsy: true })
    .withMessage('Selecciona un horario de recogida.')
    .bail()
    .matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .withMessage('Selecciona un horario de recogida válido.'),
];

const checkoutPaymentRules = [
  body('metodo')
    .exists({ checkFalsy: true })
    .withMessage('Selecciona un método de pago.')
    .bail()
    .isIn(['transferencia', 'terminal'])
    .withMessage('Selecciona transferencia/depósito o terminal física.'),
  body('referencia')
    .optional({ values: 'falsy' })
    .customSanitizer(collapseSpaces)
    .isLength({ max: 100 })
    .withMessage('La referencia no puede superar 100 caracteres.'),
  body('terminos')
    .custom((value) => ['on', 'true', '1', true, 1].includes(value))
    .withMessage('Debes aceptar los términos para confirmar el pedido.'),
  body('submissionId')
    .optional({ values: 'falsy' })
    .isString()
    .withMessage('El identificador de envío no es válido.')
    .bail()
    .isLength({ max: 64 })
    .withMessage('El identificador de envío no es válido.'),
];

const guestOrderLookupRules = [
  body('folio')
    .exists({ checkFalsy: true })
    .withMessage('Ingresa el folio del pedido.')
    .bail()
    .isString()
    .withMessage('El folio del pedido no es válido.')
    .bail()
    .trim()
    .isLength({ max: 32 })
    .withMessage('El folio del pedido no es válido.'),
  body('token')
    .exists({ checkFalsy: true })
    .withMessage('Ingresa el token de consulta.')
    .bail()
    .isString()
    .withMessage('El token de consulta no es válido.')
    .bail()
    .trim()
    .toLowerCase()
    .matches(/^[a-f0-9]{64}$/)
    .withMessage('El token de consulta no es válido.'),
];

module.exports = {
  checkoutContactRules,
  checkoutPaymentRules,
  guestOrderLookupRules,
};
