'use strict';

const crypto = require('node:crypto');
const Product = require('../models/Product');
const Branch = require('../models/Branch');
const Order = require('../models/Order');
const Setting = require('../models/Setting');
const CartService = require('./CartService');
const PricingService = require('./PricingService');
const { withTransaction } = require('../config/db');
const { AppError } = require('../utils/errors');
const { round2 } = require('../utils/money');
const {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
} = require('../utils/normalize');
const {
  buildSlots,
  scheduleSummary,
} = require('../utils/pickup');

const STATUS_LABELS = {
  recibido: 'Recibido',
  en_preparacion: 'En preparación',
  listo_despacho: 'Listo para despacho',
  en_camino: 'En camino',
  listo_recoger: 'Listo para recoger',
  entregado: 'Entregado',
};

const PAYMENT_STATUS_LABELS = {
  pending: 'Pendiente de validación',
  validated: 'Validado',
  rejected: 'Rechazado',
};

const PAYMENT_METHOD_LABELS = {
  transferencia: 'Transferencia / depósito',
  terminal: 'Terminal física en sucursal',
};

const DEFAULT_TRANSFER_INSTRUCTIONS =
  'Esta es una simulación local. No transfieras dinero real. Los datos bancarios son ficticios y solo sirven para probar el flujo de validación manual.';

function safeTokenEquals(candidate, expected) {
  if (
    typeof candidate !== 'string' ||
    typeof expected !== 'string' ||
    candidate.length !== expected.length
  ) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(expected));
}

function toInteger(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) ? parsed : null;
}

function normalizeContact(input = {}) {
  return {
    nombre: collapseSpaces(input.nombre),
    correo: normalizeEmail(input.correo),
    telefono: normalizePhone(input.telefono),
    entrega: input.entrega === 'recogida' ? 'recogida' : 'domicilio',
    calle: collapseSpaces(input.calle),
    numeroExterior: collapseSpaces(input.numeroExterior),
    numeroInterior: collapseSpaces(input.numeroInterior),
    colonia: collapseSpaces(input.colonia),
    codigoPostal: collapseSpaces(input.codigoPostal),
    referencias: collapseSpaces(input.referencias),
    sucursal: toInteger(input.sucursal),
    horario: typeof input.horario === 'string' ? input.horario.trim() : '',
    horarioLabel: collapseSpaces(input.horarioLabel),
  };
}

function defaultContactValues(user, pickupOptions) {
  const firstBranch = pickupOptions[0] || null;
  const firstSlot = firstBranch && firstBranch.slots[0] ? firstBranch.slots[0] : null;

  return {
    nombre: user ? user.fullName : '',
    correo: user ? user.email : '',
    telefono: user ? user.phone : '',
    entrega: 'domicilio',
    calle: '',
    numeroExterior: '',
    numeroInterior: '',
    colonia: '',
    codigoPostal: '',
    referencias: '',
    sucursal: firstBranch ? String(firstBranch.id) : '',
    horario: firstSlot ? firstSlot.value : '',
    horarioLabel: firstSlot ? firstSlot.label : '',
  };
}

async function listPickupOptions() {
  const branches = await Branch.listActive();

  return branches.map((branch) => {
    const slots = buildSlots(branch.schedule);

    return {
      id: Number(branch.id),
      name: branch.name,
      address: branch.address,
      phone: branch.phone || '',
      schedule: branch.schedule,
      scheduleSummary: scheduleSummary(branch.schedule),
      slots: slots.map((slot) => ({
        value: slot.value,
        label: slot.label,
      })),
    };
  });
}

async function resolvePickup(branchId, slotValue, { client = null } = {}) {
  const id = toInteger(branchId);

  if (!id) {
    throw new AppError(
      'INVALID_BRANCH',
      'Selecciona una sucursal activa para recoger tu pedido.',
      { status: 409 },
    );
  }

  const branch = await Branch.findById(id, { client });

  if (!branch || !branch.is_active) {
    throw new AppError(
      'INVALID_BRANCH',
      'La sucursal seleccionada no está disponible.',
      { status: 409 },
    );
  }

  const slot = buildSlots(branch.schedule).find(
    (option) => option.value === slotValue,
  );

  if (!slot) {
    throw new AppError(
      'INVALID_PICKUP_TIME',
      'El horario de recogida seleccionado ya no está disponible. Elige otro.',
      { status: 409 },
    );
  }

  return {
    branch,
    slot,
    pickupAt: slot.startsAt,
  };
}

async function getPaymentSettings() {
  const setting = await Setting.get('payments');
  const value = setting && setting.value ? setting.value : {};

  return {
    methods:
      Array.isArray(value.methods) && value.methods.length > 0
        ? value.methods
        : ['transferencia', 'terminal'],
    terminalRequires: value.terminal_requires || 'recogida',
    transferInstructions:
      value.transfer_instructions || DEFAULT_TRANSFER_INSTRUCTIONS,
    simulated: value.simulated !== false,
  };
}

async function getBusinessInfo() {
  const [businessSetting, contactSetting] = await Promise.all([
    Setting.get('business'),
    Setting.get('contact'),
  ]);
  const business = businessSetting && businessSetting.value ? businessSetting.value : {};
  const contact = contactSetting && contactSetting.value ? contactSetting.value : {};

  return {
    name: business.name || 'Panadería Dulces Delicias',
    currency: business.currency || 'MXN',
    locale: business.locale || 'es-MX',
    timezone: business.timezone || 'America/Mexico_City',
    email: contact.email || '',
    phone: contact.phone || '',
    address: contact.address || '',
  };
}

function contactValues(session, user, pickupOptions) {
  const defaults = defaultContactValues(user, pickupOptions);
  const stored = session && session.checkout ? session.checkout : {};

  return {
    ...defaults,
    ...stored,
    sucursal:
      stored.sucursal !== undefined && stored.sucursal !== null
        ? String(stored.sucursal)
        : defaults.sucursal,
    horario: stored.horario || defaults.horario,
    horarioLabel: stored.horarioLabel || defaults.horarioLabel,
  };
}

async function saveContact(session, input) {
  const contact = normalizeContact(input);

  if (contact.entrega === 'recogida') {
    const pickup = await resolvePickup(contact.sucursal, contact.horario);
    contact.sucursal = String(pickup.branch.id);
    contact.horario = pickup.slot.value;
    contact.horarioLabel = pickup.slot.label;
  } else {
    contact.sucursal = null;
    contact.horario = '';
    contact.horarioLabel = '';
  }

  const previous = session.checkout || {};
  session.checkout = {
    ...previous,
    ...contact,
    submissionId: previous.submissionId || null,
  };

  return session.checkout;
}

async function paymentContext(session, user) {
  const summary = await CartService.get(session);

  if (!summary.lines.length) {
    throw new AppError('EMPTY_CART', 'Tu carrito está vacío.', {
      status: 409,
    });
  }

  if (summary.hasUnavailable) {
    throw new AppError(
      'OUT_OF_STOCK',
      'Hay productos agotados en tu carrito. Quítalos para continuar con el pedido.',
      { status: 409 },
    );
  }

  const contact = session.checkout;

  if (!contact) {
    throw new AppError(
      'CHECKOUT_INCOMPLETE',
      'Completa tus datos de contacto y entrega antes de elegir el pago.',
      { status: 409 },
    );
  }

  if (!contact.submissionId) {
    contact.submissionId = crypto.randomBytes(16).toString('hex');
  }

  let branch = null;

  if (contact.entrega === 'recogida') {
    const pickup = await resolvePickup(contact.sucursal, contact.horario);
    branch = {
      id: Number(pickup.branch.id),
      name: pickup.branch.name,
      address: pickup.branch.address,
      phone: pickup.branch.phone || '',
      pickupAt: pickup.pickupAt,
      slotLabel: pickup.slot.label,
    };
    contact.horario = pickup.slot.value;
    contact.horarioLabel = pickup.slot.label;
  }

  const paymentSettings = await getPaymentSettings();

  return {
    summary,
    contact,
    branch,
    paymentSettings,
    submissionId: contact.submissionId,
    terminalAllowed:
      contact.entrega === 'recogida' &&
      paymentSettings.methods.includes('terminal'),
    user,
  };
}

function todayPrefix(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `DD-${values.year}${values.month}${values.day}`;
}

async function nextFolio(client) {
  const prefix = todayPrefix();

  // Serializa la generación del folio diario dentro de la transacción.
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [prefix]);
  const { rows } = await client.query(
    `SELECT folio
       FROM orders
      WHERE folio LIKE $1
      ORDER BY folio DESC
      LIMIT 1`,
    [`${prefix}-%`],
  );

  let sequence = 1;

  if (rows[0]) {
    const parsed = Number.parseInt(String(rows[0].folio).slice(prefix.length + 1), 10);
    if (Number.isInteger(parsed) && parsed >= 1) {
      sequence = parsed + 1;
    }
  }

  return `${prefix}-${String(sequence).padStart(4, '0')}`;
}

function mapOrder({ order, items, payment, history }) {
  const isPickup = order.delivery_type === 'recogida';

  return {
    id: Number(order.id),
    folio: order.folio,
    publicToken: order.public_token,
    userId: order.user_id === null ? null : Number(order.user_id),
    customer: {
      name: order.customer_name,
      email: order.customer_email,
      phone: order.customer_phone,
    },
    deliveryType: order.delivery_type,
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
            schedule: order.branch_schedule || null,
          },
    pickupAt: order.pickup_at,
    status: order.status,
    statusLabel: STATUS_LABELS[order.status] || order.status,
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
          method: payment.method,
          methodLabel: PAYMENT_METHOD_LABELS[payment.method] || payment.method,
          status: payment.status,
          statusLabel:
            PAYMENT_STATUS_LABELS[payment.status] || payment.status,
          amount: Number(payment.amount),
          reference: payment.transfer_reference || '',
          validatedAt: payment.validated_at,
        }
      : null,
    history: history.map((entry) => ({
      id: Number(entry.id),
      previousStatus: entry.previous_status,
      newStatus: entry.new_status,
      newStatusLabel: STATUS_LABELS[entry.new_status] || entry.new_status,
      note: entry.note || '',
      createdAt: entry.created_at,
    })),
  };
}

async function createOrder({
  session,
  user,
  method,
  reference = '',
  submissionId = '',
}) {
  // Reintento del mismo formulario: devuelve el pedido ya creado.
  if (
    session.lastCheckout &&
    submissionId &&
    session.lastCheckout.submissionId === submissionId
  ) {
    return {
      folio: session.lastCheckout.folio,
      token: session.lastCheckout.token,
      duplicate: true,
    };
  }

  const contact = session.checkout;

  if (!contact) {
    throw new AppError(
      'CHECKOUT_INCOMPLETE',
      'Completa tus datos de contacto y entrega antes de confirmar el pedido.',
      { status: 409 },
    );
  }

  if (!['transferencia', 'terminal'].includes(method)) {
    throw new AppError(
      'INVALID_PAYMENT_METHOD',
      'Selecciona un método de pago válido.',
      { status: 400 },
    );
  }

  if (method === 'terminal' && contact.entrega !== 'recogida') {
    throw new AppError(
      'PAYMENT_METHOD_NOT_ALLOWED',
      'El pago con terminal física solo está disponible para pedidos de recogida en sucursal.',
      { status: 409 },
    );
  }

  const cartLines = CartService.lines(session);

  if (cartLines.length === 0) {
    throw new AppError('EMPTY_CART', 'Tu carrito está vacío.', {
      status: 409,
    });
  }

  const result = await withTransaction(async (client) => {
    const productRows = await Product.findByIds(
      cartLines.map((line) => line.productId),
      { client, forUpdate: true },
    );
    const products = new Map(
      productRows.map((row) => [Number(row.id), PricingService.priceProduct(row)]),
    );
    const items = [];
    let subtotal = 0;
    let total = 0;

    for (const line of cartLines) {
      const product = products.get(line.productId);

      if (!product || !product.isActive) {
        throw new AppError(
          'PRODUCT_NOT_FOUND',
          'Uno de los productos de tu carrito ya no está disponible. Vuelve al carrito para revisarlo.',
          { status: 409 },
        );
      }

      if (!product.available) {
        throw new AppError(
          'OUT_OF_STOCK',
          `“${product.name}” está agotado. Quítalo del carrito para continuar.`,
          { status: 409 },
        );
      }

      if (line.quantity > product.stock) {
        throw new AppError(
          'OUT_OF_STOCK',
          `Solo hay ${product.stock} ${
            product.stock === 1 ? 'unidad' : 'unidades'
          } disponibles de “${product.name}”. Ajusta la cantidad en tu carrito.`,
          { status: 409 },
        );
      }

      const lineTotal = PricingService.lineTotal(
        product.finalPrice,
        line.quantity,
      );

      items.push({
        productId: product.id,
        productName: product.name,
        unitPrice: product.finalPrice,
        unitDiscountPercent: product.discountPercent,
        quantity: line.quantity,
        lineTotal,
      });

      subtotal = round2(
        subtotal + PricingService.lineTotal(product.basePrice, line.quantity),
      );
      total = round2(total + lineTotal);
    }

    const discountTotal = round2(subtotal - total);

    let branchId = null;
    let pickupAt = null;

    if (contact.entrega === 'recogida') {
      const pickup = await resolvePickup(contact.sucursal, contact.horario, {
        client,
      });
      branchId = pickup.branch.id;
      pickupAt = pickup.pickupAt;
    }

    const folio = await nextFolio(client);
    const publicToken = crypto.randomBytes(32).toString('hex');

    const order = await Order.create(client, {
      folio,
      publicToken,
      userId: user ? user.id : null,
      customerName: contact.nombre,
      customerEmail: contact.correo,
      customerPhone: contact.telefono,
      deliveryType: contact.entrega,
      addressLine: contact.entrega === 'domicilio' ? contact.calle : null,
      addressNumber:
        contact.entrega === 'domicilio' ? contact.numeroExterior : null,
      addressInterior:
        contact.entrega === 'domicilio' && contact.numeroInterior
          ? contact.numeroInterior
          : null,
      neighborhood:
        contact.entrega === 'domicilio' ? contact.colonia : null,
      postalCode:
        contact.entrega === 'domicilio' ? contact.codigoPostal : null,
      addressReferences:
        contact.entrega === 'domicilio' && contact.referencias
          ? contact.referencias
          : null,
      branchId,
      pickupAt,
      subtotal,
      discountTotal,
      total,
    });

    await Order.addItems(client, order.id, items);
    await Order.addPayment(client, {
      orderId: order.id,
      method,
      amount: total,
      transferReference:
        method === 'transferencia' ? collapseSpaces(reference) || null : null,
    });
    await Order.addHistory(client, {
      orderId: order.id,
      previousStatus: null,
      newStatus: 'recibido',
      changedBy: user ? user.id : null,
      note: 'Pedido creado desde el checkout.',
    });

    return { order, token: publicToken };
  });

  CartService.clear(session);
  delete session.checkout;

  if (!session.orderTokens) {
    session.orderTokens = {};
  }
  session.orderTokens[result.order.folio] = result.token;

  session.lastCheckout = {
    submissionId: submissionId || null,
    folio: result.order.folio,
    token: result.token,
  };

  return {
    folio: result.order.folio,
    token: result.token,
    duplicate: false,
  };
}

async function getOrderForViewer(folio, { user = null, token = '', session = null } = {}) {
  const data = await Order.findByFolio(folio);

  if (!data) {
    return null;
  }

  const order = mapOrder(data);
  const owner =
    Boolean(user) &&
    order.userId !== null &&
    Number(order.userId) === Number(user.id);
  const staff =
    Boolean(user) &&
    ['empleado', 'cocina', 'repartidor', 'administrador'].includes(user.role);
  const sessionToken =
    session && session.orderTokens ? session.orderTokens[folio] : null;
  const tokenAllowed =
    safeTokenEquals(token, order.publicToken) ||
    safeTokenEquals(sessionToken, order.publicToken);

  if (!owner && !staff && !tokenAllowed) {
    return null;
  }

  return {
    order,
    accessToken: token || sessionToken || '',
    isOwner: owner,
    isStaff: staff,
  };
}

async function getConfirmationData(folio, viewer) {
  const [result, business, paymentSettings] = await Promise.all([
    getOrderForViewer(folio, viewer),
    getBusinessInfo(),
    getPaymentSettings(),
  ]);

  if (!result) {
    return null;
  }

  return {
    ...result,
    business,
    paymentSettings,
  };
}

async function getTicketData(folio, viewer) {
  return getConfirmationData(folio, viewer);
}

module.exports = {
  listPickupOptions,
  resolvePickup,
  defaultContactValues,
  contactValues,
  saveContact,
  paymentContext,
  createOrder,
  getOrderForViewer,
  getConfirmationData,
  getTicketData,
  getBusinessInfo,
  getPaymentSettings,
  STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
};
