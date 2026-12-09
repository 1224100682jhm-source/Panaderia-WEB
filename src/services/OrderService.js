'use strict';

const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const { withTransaction } = require('../config/db');
const { AppError } = require('../utils/errors');
const {
  STATUS_LABELS,
  ORDER_STATUSES,
  ACTIVE_STATUSES,
  DELIVERY_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  DELIVERY_STATUS_LABELS,
  transitionOptions,
  isTargetAllowed,
} = require('../utils/orderStatus');

const STAFF_ROLES = ['empleado', 'cocina', 'repartidor', 'administrador'];
const PAYMENT_ROLES = ['empleado', 'administrador'];
const COURIER_ASSIGNMENT_ROLES = ['empleado', 'administrador'];

function fail(code, message, status = 409) {
  throw new AppError(code, message, { status });
}

function assertRole(viewer, roles, message) {
  if (!viewer || !roles.includes(viewer.role)) {
    fail('FORBIDDEN', message, 403);
  }
}

function paymentStatusLabel(status) {
  return PAYMENT_STATUS_LABELS[status] || status || '';
}

function paymentMethodLabel(method) {
  return PAYMENT_METHOD_LABELS[method] || method || '';
}

function deliveryTypeLabel(type) {
  return DELIVERY_TYPE_LABELS[type] || type;
}

function attentionLabel(order) {
  if (order.status === 'recibido') {
    if (order.payment_status === 'rejected') {
      return 'Pago rechazado';
    }
    if (
      order.payment_method === 'transferencia' &&
      order.payment_status !== 'validated'
    ) {
      return 'Validar pago';
    }
    return 'Aceptar pedido';
  }

  if (order.status === 'en_preparacion') {
    return 'En preparación';
  }

  if (order.status === 'listo_despacho') {
    return order.courier_name ? 'Listo para despacho' : 'Asignar repartidor';
  }

  if (order.status === 'listo_recoger') {
    return 'Listo para recoger';
  }

  if (order.status === 'en_camino') {
    return 'En camino';
  }

  return 'Entregado';
}

function mapSummary(row) {
  return {
    id: Number(row.id),
    folio: row.folio,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    deliveryType: row.delivery_type,
    deliveryTypeLabel: deliveryTypeLabel(row.delivery_type),
    status: row.status,
    statusLabel: STATUS_LABELS[row.status] || row.status,
    paymentMethod: row.payment_method,
    paymentMethodLabel: paymentMethodLabel(row.payment_method),
    paymentStatus: row.payment_status,
    paymentStatusLabel: paymentStatusLabel(row.payment_status),
    total: Number(row.total),
    itemCount: Number(row.item_count || 0),
    branchName: row.branch_name || '',
    courierId: row.courier_id === null ? null : Number(row.courier_id),
    courierName: row.courier_name || '',
    createdAt: row.created_at,
    acceptedAt: row.accepted_at,
    deliveredAt: row.delivered_at,
    attentionLabel: attentionLabel(row),
  };
}

function mapCustomerSummary(row) {
  return {
    folio: row.folio,
    deliveryTypeLabel: deliveryTypeLabel(row.delivery_type),
    statusLabel: STATUS_LABELS[row.status] || row.status,
    paymentStatusLabel: row.payment_status
      ? paymentStatusLabel(row.payment_status)
      : 'Sin pago registrado',
    paymentMethodLabel: row.payment_method
      ? paymentMethodLabel(row.payment_method)
      : '',
    total: Number(row.total),
    itemCount: Number(row.item_count || 0),
    createdAt: row.created_at,
  };
}

function mapDetail(data) {
  const { order, items, payment, delivery, history } = data;
  const isPickup = order.delivery_type === 'recogida';

  return {
    id: Number(order.id),
    folio: order.folio,
    status: order.status,
    statusLabel: STATUS_LABELS[order.status] || order.status,
    deliveryType: order.delivery_type,
    deliveryTypeLabel: deliveryTypeLabel(order.delivery_type),
    customer: {
      name: order.customer_name,
      email: order.customer_email,
      phone: order.customer_phone,
    },
    address: isPickup
      ? null
      : {
          line: order.address_line || '',
          number: order.address_number || '',
          interior: order.address_interior || '',
          neighborhood: order.neighborhood || '',
          postalCode: order.postal_code || '',
          references: order.address_references || '',
        },
    branch:
      order.branch_id === null
        ? null
        : {
            id: Number(order.branch_id),
            name: order.branch_name || '',
            address: order.branch_address || '',
            phone: order.branch_phone || '',
          },
    pickupAt: order.pickup_at,
    subtotal: Number(order.subtotal),
    discountTotal: Number(order.discount_total),
    total: Number(order.total),
    createdAt: order.created_at,
    acceptedAt: order.accepted_at,
    deliveredAt: order.delivered_at,
    items: items.map((item) => ({
      id: Number(item.id),
      productId: item.product_id === null ? null : Number(item.product_id),
      name: item.product_name,
      unitPrice: Number(item.unit_price),
      unitDiscountPercent: Number(item.unit_discount_percent),
      quantity: Number(item.quantity),
      lineTotal: Number(item.line_total),
    })),
    payment: payment
      ? {
          id: Number(payment.id),
          method: payment.method,
          methodLabel: paymentMethodLabel(payment.method),
          status: payment.status,
          statusLabel: paymentStatusLabel(payment.status),
          amount: Number(payment.amount),
          reference: payment.transfer_reference || '',
          validatedBy: payment.validated_by === null ? null : Number(payment.validated_by),
          validatedByName: payment.validated_by_name || '',
          validatedAt: payment.validated_at,
        }
      : null,
    delivery: delivery
      ? {
          id: Number(delivery.id),
          courierId:
            delivery.courier_id === null ? null : Number(delivery.courier_id),
          courierName: delivery.courier_name || '',
          status: delivery.status,
          statusLabel: DELIVERY_STATUS_LABELS[delivery.status] || delivery.status,
          assignedAt: delivery.assigned_at,
          deliveredAt: delivery.delivered_at,
        }
      : null,
    history: history.map((entry) => ({
      id: Number(entry.id),
      previousStatus: entry.previous_status,
      previousStatusLabel: entry.previous_status
        ? STATUS_LABELS[entry.previous_status] || entry.previous_status
        : '',
      newStatus: entry.new_status,
      newStatusLabel: STATUS_LABELS[entry.new_status] || entry.new_status,
      isNote: entry.previous_status === entry.new_status,
      changedBy: entry.changed_by === null ? null : Number(entry.changed_by),
      changedByName: entry.changed_by_name || '',
      note: entry.note || '',
      createdAt: entry.created_at,
    })),
  };
}

function paymentBlockReason(order, targetStatus) {
  const payment = order.payment;

  if (targetStatus === 'en_preparacion') {
    if (!payment) {
      return 'El pedido no tiene un pago registrado.';
    }
    if (payment.method === 'transferencia' && payment.status !== 'validated') {
      return 'Valida la transferencia antes de iniciar la preparación.';
    }
  }

  if (targetStatus === 'en_camino' && !order.delivery?.courierId) {
    return 'Asigna un repartidor antes de marcar el pedido en camino.';
  }

  if (targetStatus === 'entregado') {
    if (!payment || payment.status !== 'validated') {
      return 'El pago debe estar validado antes de entregar el pedido.';
    }
  }

  return null;
}

function availableActions(order, viewer) {
  const actions = [];
  const options = transitionOptions(order.status);

  for (const [targetStatus, transition] of Object.entries(options)) {
    if (!isTargetAllowed({ status: order.status, delivery_type: order.deliveryType }, targetStatus)) {
      continue;
    }

    if (!transition.roles.includes(viewer.role)) {
      continue;
    }

    if (
      viewer.role === 'repartidor' &&
      (!order.delivery || order.delivery.courierId !== Number(viewer.id))
    ) {
      continue;
    }

    actions.push({
      targetStatus,
      label: transition.label,
      blockedReason: paymentBlockReason(order, targetStatus),
    });
  }

  return actions;
}

function paymentWarning(order) {
  if (!order.payment) {
    return 'El pedido no tiene un pago registrado.';
  }

  if (order.payment.status === 'rejected') {
    return 'El pago fue rechazado. El pedido no puede avanzar; no se implementan cancelaciones ni reembolsos en esta versión.';
  }

  if (order.payment.status === 'pending') {
    if (
      order.payment.method === 'transferencia' &&
      order.status === 'recibido'
    ) {
      return 'El pago por transferencia está pendiente. Valídalo antes de iniciar la preparación.';
    }

    if (order.payment.method === 'terminal') {
      return 'El pago con terminal física está pendiente. El personal debe validarlo antes de entregar el pedido.';
    }
  }

  return null;
}

async function listOrders({ viewer, filters, page, perPage = 15 }) {
  assertRole(
    viewer,
    STAFF_ROLES,
    'Solo el personal puede consultar la operación de pedidos.',
  );

  const statuses = filters.status ? [filters.status] : [...ACTIVE_STATUSES];
  const courierId = viewer.role === 'repartidor' ? Number(viewer.id) : null;
  const scope = {
    statuses,
    search: filters.search,
    deliveryType: filters.deliveryType,
    courierId,
  };

  let total = await Order.countForStaff(scope);
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  let safePage = Math.min(Math.max(page, 1), totalPages);

  if (safePage !== page) {
    total = await Order.countForStaff(scope);
  }

  const rows = await Order.listForStaff({
    ...scope,
    page: safePage,
    perPage,
  });
  const counts = await Order.countByStatus({
    search: filters.search,
    deliveryType: filters.deliveryType,
    courierId,
  });

  return {
    orders: rows.map(mapSummary),
    total,
    page: safePage,
    totalPages,
    perPage,
    from: total === 0 ? 0 : (safePage - 1) * perPage + 1,
    to: Math.min(safePage * perPage, total),
    counts,
  };
}

async function listCustomerOrders(userId) {
  const rows = await Order.listForCustomer(userId);
  return rows.map(mapCustomerSummary);
}

async function getDetail(folio, viewer) {
  assertRole(
    viewer,
    STAFF_ROLES,
    'Solo el personal puede consultar la operación de pedidos.',
  );

  const data = await Order.findByFolio(folio);

  if (!data) {
    return null;
  }

  if (
    viewer.role === 'repartidor' &&
    (!data.delivery ||
      Number(data.delivery.courier_id) !== Number(viewer.id))
  ) {
    return null;
  }

  const order = mapDetail(data);
  const canAssignCourier =
    COURIER_ASSIGNMENT_ROLES.includes(viewer.role) &&
    order.deliveryType === 'domicilio' &&
    !['en_camino', 'entregado'].includes(order.status);
  const couriers = canAssignCourier ? await User.listActiveCouriers() : [];

  return {
    order,
    actions: availableActions(order, viewer),
    canValidatePayment:
      PAYMENT_ROLES.includes(viewer.role) &&
      order.payment !== null &&
      order.payment.status === 'pending',
    canRejectPayment:
      PAYMENT_ROLES.includes(viewer.role) &&
      order.payment !== null &&
      order.payment.status === 'pending',
    canAssignCourier,
    paymentWarning: paymentWarning(order),
    couriers: couriers.map((courier) => ({
      id: Number(courier.id),
      fullName: courier.full_name,
    })),
  };
}

async function transition({ folio, targetStatus, viewer }) {
  if (!ORDER_STATUSES.includes(targetStatus)) {
    fail('INVALID_STATUS', 'Selecciona un estado de pedido válido.', 400);
  }

  return withTransaction(async (client) => {
    const order = await Order.lockByFolio(client, folio);

    if (!order) {
      fail('ORDER_NOT_FOUND', 'El pedido no existe.', 404);
    }

    const delivery = await Order.findDeliveryForUpdate(client, order.id);

    if (
      viewer.role === 'repartidor' &&
      (!delivery || Number(delivery.courier_id) !== Number(viewer.id))
    ) {
      fail(
        'FORBIDDEN',
        'Solo puedes actualizar las entregas que tienes asignadas.',
        403,
      );
    }

    const transitionConfig = transitionOptions(order.status)[targetStatus];

    if (
      !transitionConfig ||
      !isTargetAllowed(order, targetStatus)
    ) {
      fail(
        'INVALID_TRANSITION',
        `No se puede cambiar un pedido de “${
          STATUS_LABELS[order.status] || order.status
        }” a “${STATUS_LABELS[targetStatus] || targetStatus}”.`,
        409,
      );
    }

    assertRole(
      viewer,
      transitionConfig.roles,
      'Tu rol no puede realizar esta transición de pedido.',
    );

    const payment = await Order.findPaymentForUpdate(client, order.id);

    if (targetStatus === 'en_preparacion') {
      if (!payment) {
        fail('PAYMENT_MISSING', 'El pedido no tiene un pago registrado.', 409);
      }

      if (payment.method === 'transferencia' && payment.status !== 'validated') {
        fail(
          'PAYMENT_NOT_VALIDATED',
          'Valida la transferencia antes de iniciar la preparación.',
          409,
        );
      }

      const items = await Order.listItems(client, order.id);
      const required = new Map();

      for (const item of items) {
        if (item.product_id === null) {
          continue;
        }
        const productId = Number(item.product_id);
        required.set(
          productId,
          (required.get(productId) || 0) + Number(item.quantity),
        );
      }

      if (required.size > 0) {
        const locked = await Product.lockStock(client, [...required.keys()]);
        const products = new Map(
          locked.map((product) => [Number(product.id), product]),
        );

        for (const [productId, quantity] of required.entries()) {
          const product = products.get(productId);

          // Si el producto se eliminó, el pedido conserva su snapshot y no hay
          // existencias que descontar.
          if (!product) {
            continue;
          }

          const available = Number(product.stock);

          if (available < quantity) {
            fail(
              'INSUFFICIENT_STOCK',
              `No hay existencias suficientes de “${product.name}”. Disponibles: ${available}, requeridas: ${quantity}.`,
              409,
            );
          }

          const updated = await Product.decrementStock(
            client,
            productId,
            quantity,
          );

          if (!updated) {
            fail(
              'INSUFFICIENT_STOCK',
              `Las existencias de “${product.name}” cambiaron. Vuelve a intentarlo.`,
              409,
            );
          }
        }
      }
    }

    if (targetStatus === 'en_camino' && !delivery?.courier_id) {
      fail(
        'COURIER_REQUIRED',
        'Asigna un repartidor antes de marcar el pedido en camino.',
        409,
      );
    }

    if (targetStatus === 'entregado' && (!payment || payment.status !== 'validated')) {
      fail(
        'PAYMENT_NOT_VALIDATED',
        'El pago debe estar validado antes de entregar el pedido.',
        409,
      );
    }

    const updated = await Order.updateStatus(client, {
      orderId: order.id,
      fromStatus: order.status,
      toStatus: targetStatus,
      markAccepted: targetStatus === 'en_preparacion',
      markDelivered: targetStatus === 'entregado',
    });

    if (!updated) {
      fail(
        'STATUS_CONFLICT',
        'El pedido cambió mientras se procesaba la solicitud. Recarga la página.',
        409,
      );
    }

    if (targetStatus === 'en_camino' && delivery) {
      await Order.updateDeliveryStatus(client, order.id, 'in_transit');
    }

    if (targetStatus === 'entregado' && delivery) {
      await Order.updateDeliveryStatus(client, order.id, 'delivered');
    }

    await Order.addHistory(client, {
      orderId: order.id,
      previousStatus: order.status,
      newStatus: targetStatus,
      changedBy: viewer.id,
      note: transitionConfig.note,
    });

    return { folio: order.folio, status: targetStatus };
  });
}

async function setPaymentStatus({ folio, viewer, status }) {
  assertRole(
    viewer,
    PAYMENT_ROLES,
    'Solo un empleado o administrador puede validar pagos.',
  );

  return withTransaction(async (client) => {
    const order = await Order.lockByFolio(client, folio);

    if (!order) {
      fail('ORDER_NOT_FOUND', 'El pedido no existe.', 404);
    }

    const payment = await Order.findPaymentForUpdate(client, order.id);

    if (!payment) {
      fail('PAYMENT_NOT_FOUND', 'El pedido no tiene un pago registrado.', 404);
    }

    if (payment.status !== 'pending') {
      fail(
        'PAYMENT_ALREADY_REVIEWED',
        payment.status === 'validated'
          ? 'El pago ya está validado.'
          : 'El pago ya fue rechazado.',
        409,
      );
    }

    const updated = await Order.updatePaymentStatus(
      client,
      payment.id,
      status,
      viewer.id,
    );

    if (!updated) {
      fail(
        'PAYMENT_CONFLICT',
        'El pago cambió mientras se procesaba la solicitud. Recarga la página.',
        409,
      );
    }

    const validated = status === 'validated';

    await Order.addHistory(client, {
      orderId: order.id,
      previousStatus: order.status,
      newStatus: order.status,
      changedBy: viewer.id,
      note: validated
        ? `Pago validado manualmente (${paymentMethodLabel(payment.method)}).`
        : `Pago rechazado manualmente (${paymentMethodLabel(payment.method)}).`,
    });

    return { folio: order.folio, status };
  });
}

async function validatePayment({ folio, viewer }) {
  return setPaymentStatus({ folio, viewer, status: 'validated' });
}

async function rejectPayment({ folio, viewer }) {
  return setPaymentStatus({ folio, viewer, status: 'rejected' });
}

async function assignCourier({ folio, courierId, viewer }) {
  assertRole(
    viewer,
    COURIER_ASSIGNMENT_ROLES,
    'Solo un empleado o administrador puede asignar repartidores.',
  );

  const courier = await User.findActiveCourierById(courierId);

  if (!courier) {
    fail(
      'INVALID_COURIER',
      'Selecciona un repartidor activo de la lista.',
      409,
    );
  }

  return withTransaction(async (client) => {
    const order = await Order.lockByFolio(client, folio);

    if (!order) {
      fail('ORDER_NOT_FOUND', 'El pedido no existe.', 404);
    }

    if (order.delivery_type !== 'domicilio') {
      fail(
        'NOT_DELIVERY_ORDER',
        'Solo los pedidos a domicilio requieren repartidor.',
        409,
      );
    }

    if (['en_camino', 'entregado'].includes(order.status)) {
      fail(
        'DELIVERY_ALREADY_STARTED',
        'El pedido ya salió a reparto o fue entregado; no puedes reasignarlo.',
        409,
      );
    }

    const delivery = await Order.upsertDelivery(client, {
      orderId: order.id,
      courierId: courier.id,
    });

    await Order.addHistory(client, {
      orderId: order.id,
      previousStatus: order.status,
      newStatus: order.status,
      changedBy: viewer.id,
      note: `Repartidor asignado: ${courier.full_name}.`,
    });

    return {
      folio: order.folio,
      courierId: Number(delivery.courier_id),
      courierName: courier.full_name,
    };
  });
}

module.exports = {
  listOrders,
  listCustomerOrders,
  getDetail,
  transition,
  validatePayment,
  rejectPayment,
  assignCourier,
  mapSummary,
  mapDetail,
};
