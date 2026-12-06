'use strict';

const ROLE_LABELS = Object.freeze({
  cliente: 'Cliente',
  empleado: 'Empleado',
  cocina: 'Cocina',
  repartidor: 'Repartidor',
  administrador: 'Administrador',
});

const STAFF_ROLE_SLUGS = Object.freeze([
  'administrador',
  'empleado',
  'cocina',
  'repartidor',
]);

const ROLE_MATRIX = Object.freeze({
  cliente: ['perfil-propio', 'historial-propio', 'checkout-con-cuenta'],
  empleado: ['pedidos:gestionar', 'pagos:validar', 'catalogo:consultar'],
  cocina: ['pedidos:preparar'],
  repartidor: ['entregas:propias'],
  administrador: ['*'],
});

function isStaffRole(role) {
  return STAFF_ROLE_SLUGS.includes(role);
}

function can(user, allowedRoles) {
  return Boolean(user && allowedRoles.includes(user.role));
}

module.exports = {
  ROLE_LABELS,
  ROLE_MATRIX,
  STAFF_ROLE_SLUGS,
  isStaffRole,
  can,
};
