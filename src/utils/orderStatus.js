'use strict';

const STATUS_LABELS = Object.freeze({
  recibido: 'Recibido',
  en_preparacion: 'En preparación',
  listo_despacho: 'Listo para despacho',
  en_camino: 'En camino',
  listo_recoger: 'Listo para recoger',
  entregado: 'Entregado',
});

const ORDER_STATUSES = Object.freeze(Object.keys(STATUS_LABELS));

const ACTIVE_STATUSES = Object.freeze([
  'recibido',
  'en_preparacion',
  'listo_despacho',
  'listo_recoger',
  'en_camino',
]);

const DELIVERY_TYPE_LABELS = Object.freeze({
  domicilio: 'A domicilio',
  recogida: 'Recoger en sucursal',
});

const PAYMENT_STATUS_LABELS = Object.freeze({
  pending: 'Pendiente de validación',
  validated: 'Validado',
  rejected: 'Rechazado',
});

const PAYMENT_METHOD_LABELS = Object.freeze({
  transferencia: 'Transferencia / depósito',
  terminal: 'Terminal física en sucursal',
});

const DELIVERY_STATUS_LABELS = Object.freeze({
  pending: 'Pendiente',
  assigned: 'Asignada',
  in_transit: 'En camino',
  delivered: 'Entregada',
});

// Cada transición declara los roles que pueden ejecutarla. La validación del
// pago, la asignación de repartidor y el descuento de stock se comprueban en el
// servicio dentro de la misma transacción.
const TRANSITIONS = Object.freeze({
  recibido: {
    en_preparacion: {
      roles: ['empleado', 'cocina', 'administrador'],
      label: 'Iniciar preparación',
      note: 'Pedido aceptado; se descontó el stock vendible.',
    },
  },
  en_preparacion: {
    listo_despacho: {
      roles: ['empleado', 'cocina', 'administrador'],
      label: 'Marcar listo para despacho',
      note: 'Pedido listo para despacho a domicilio.',
    },
    listo_recoger: {
      roles: ['empleado', 'cocina', 'administrador'],
      label: 'Marcar listo para recoger',
      note: 'Pedido listo para recoger en sucursal.',
    },
  },
  listo_despacho: {
    en_camino: {
      roles: ['repartidor', 'empleado', 'administrador'],
      label: 'Marcar en camino',
      note: 'Pedido en camino con el repartidor asignado.',
    },
  },
  en_camino: {
    entregado: {
      roles: ['repartidor', 'empleado', 'administrador'],
      label: 'Marcar entregado',
      note: 'Pedido entregado al cliente.',
    },
  },
  listo_recoger: {
    entregado: {
      roles: ['empleado', 'administrador'],
      label: 'Marcar entregado',
      note: 'Pedido entregado en sucursal.',
    },
  },
  entregado: Object.freeze({}),
});

function statusLabel(status) {
  return STATUS_LABELS[status] || status;
}

function deliveryTypeLabel(deliveryType) {
  return DELIVERY_TYPE_LABELS[deliveryType] || deliveryType;
}

function transitionOptions(status) {
  return TRANSITIONS[status] || {};
}

function isTargetAllowed(order, targetStatus) {
  const options = transitionOptions(order.status);

  if (!options[targetStatus]) {
    return false;
  }

  if (order.status === 'en_preparacion') {
    return order.delivery_type === 'domicilio'
      ? targetStatus === 'listo_despacho'
      : targetStatus === 'listo_recoger';
  }

  return true;
}

module.exports = {
  STATUS_LABELS,
  ORDER_STATUSES,
  ACTIVE_STATUSES,
  DELIVERY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  DELIVERY_STATUS_LABELS,
  TRANSITIONS,
  statusLabel,
  deliveryTypeLabel,
  transitionOptions,
  isTargetAllowed,
};
