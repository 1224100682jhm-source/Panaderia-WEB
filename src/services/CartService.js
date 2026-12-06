'use strict';

const Product = require('../models/Product');
const PricingService = require('./PricingService');
const { AppError } = require('../utils/errors');
const { round2 } = require('../utils/money');

function emptySummary() {
  return {
    lines: [],
    notices: [],
    itemCount: 0,
    baseSubtotal: 0,
    discountTotal: 0,
    total: 0,
    hasUnavailable: false,
  };
}

function readLines(session) {
  if (!session) {
    return [];
  }

  if (!Array.isArray(session.cart)) {
    session.cart = [];
    return [];
  }

  // Normaliza y une duplicados para que la sesión nunca guarde datos inválidos.
  const quantities = new Map();

  for (const item of session.cart) {
    const productId = Number.parseInt(item && item.productId, 10);
    const quantity = Number.parseInt(item && item.quantity, 10);

    if (!Number.isInteger(productId) || productId <= 0) {
      continue;
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      continue;
    }

    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }

  return [...quantities.entries()].map(([productId, quantity]) => ({
    productId,
    quantity,
  }));
}

function writeLines(session, lines) {
  if (session) {
    session.cart = lines;
  }
}

function quantities(session) {
  const result = {};

  for (const line of readLines(session)) {
    result[line.productId] = line.quantity;
  }

  return result;
}

function count(session) {
  return readLines(session).reduce((total, line) => total + line.quantity, 0);
}

function unitLabel(quantity) {
  return quantity === 1 ? 'unidad' : 'unidades';
}

async function get(session) {
  const cart = readLines(session);

  if (cart.length === 0) {
    writeLines(session, []);
    return emptySummary();
  }

  const rows = await Product.findByIds(cart.map((line) => line.productId));
  const products = new Map(
    rows.map((row) => [Number(row.id), PricingService.priceProduct(row)]),
  );

  const lines = [];
  const notices = [];
  const nextCart = [];
  let baseSubtotal = 0;
  let discountTotal = 0;
  let total = 0;
  let itemCount = 0;
  let hasUnavailable = false;

  for (const entry of cart) {
    const product = products.get(entry.productId);

    if (!product || !product.isActive) {
      const label = product ? `“${product.name}”` : 'Un producto';
      notices.push({
        type: 'warning',
        message: `${label} ya no está disponible y se quitó del carrito.`,
      });
      continue;
    }

    if (!product.available) {
      hasUnavailable = true;
      lines.push({
        product,
        quantity: entry.quantity,
        available: false,
        lineTotal: 0,
      });
      nextCart.push(entry);
      continue;
    }

    let quantity = entry.quantity;

    if (quantity > product.stock) {
      notices.push({
        type: 'warning',
        message: `Solo hay ${product.stock} ${unitLabel(product.stock)} de “${product.name}”; ajustamos la cantidad.`,
      });
      quantity = product.stock;
    }

    const lineTotal = PricingService.lineTotal(product.finalPrice, quantity);

    lines.push({
      product,
      quantity,
      available: true,
      lineTotal,
    });
    nextCart.push({ productId: product.id, quantity });

    itemCount += quantity;
    baseSubtotal = round2(baseSubtotal + PricingService.lineTotal(product.basePrice, quantity));
    discountTotal = round2(
      discountTotal + PricingService.lineTotal(product.discountAmount, quantity),
    );
    total = round2(total + lineTotal);
  }

  writeLines(session, nextCart);

  return {
    lines,
    notices,
    itemCount,
    baseSubtotal,
    discountTotal,
    total,
    hasUnavailable,
  };
}

async function add(session, productId, quantity) {
  const amount = Number.parseInt(quantity, 10);

  if (!Number.isInteger(amount) || amount < 1) {
    throw new AppError('INVALID_QUANTITY', 'La cantidad debe ser un entero mayor a cero.', {
      status: 400,
    });
  }

  const row = await Product.findById(productId);

  if (!row) {
    throw new AppError(
      'PRODUCT_NOT_FOUND',
      'El producto no existe o ya no está disponible.',
      { status: 404 },
    );
  }

  const product = PricingService.priceProduct(row);

  if (!product.available) {
    throw new AppError(
      'OUT_OF_STOCK',
      `“${product.name}” está agotado y no se puede agregar al carrito.`,
      { status: 409 },
    );
  }

  const lines = readLines(session);
  const line = lines.find((item) => item.productId === product.id);
  const nextQuantity = (line ? line.quantity : 0) + amount;

  if (nextQuantity > product.stock) {
    throw new AppError(
      'OUT_OF_STOCK',
      `Solo hay ${product.stock} ${unitLabel(product.stock)} disponibles de “${product.name}”.`,
      { status: 409 },
    );
  }

  if (line) {
    line.quantity = nextQuantity;
  } else {
    lines.push({ productId: product.id, quantity: nextQuantity });
  }

  writeLines(session, lines);

  return {
    product,
    quantity: nextQuantity,
    added: amount,
  };
}

async function update(session, productId, quantity) {
  const amount = Number.parseInt(quantity, 10);

  if (!Number.isInteger(amount) || amount < 1) {
    throw new AppError('INVALID_QUANTITY', 'La cantidad debe ser un entero mayor a cero.', {
      status: 400,
    });
  }

  const lines = readLines(session);
  const line = lines.find((item) => item.productId === Number(productId));

  if (!line) {
    throw new AppError('CART_ITEM_NOT_FOUND', 'Ese producto no está en tu carrito.', {
      status: 404,
    });
  }

  const row = await Product.findById(productId);

  if (!row) {
    throw new AppError(
      'PRODUCT_NOT_FOUND',
      'El producto ya no está disponible. Quítalo del carrito para continuar.',
      { status: 404 },
    );
  }

  const product = PricingService.priceProduct(row);

  if (!product.available) {
    throw new AppError(
      'OUT_OF_STOCK',
      `“${product.name}” está agotado. Quítalo del carrito para continuar.`,
      { status: 409 },
    );
  }

  if (amount > product.stock) {
    throw new AppError(
      'OUT_OF_STOCK',
      `Solo hay ${product.stock} ${unitLabel(product.stock)} disponibles de “${product.name}”.`,
      { status: 409 },
    );
  }

  line.quantity = amount;
  writeLines(session, lines);

  return { product, quantity: amount };
}

function remove(session, productId) {
  const id = Number(productId);
  const lines = readLines(session);
  const nextLines = lines.filter((item) => item.productId !== id);

  writeLines(session, nextLines);

  return { removed: nextLines.length !== lines.length };
}

function clear(session) {
  writeLines(session, []);
}

module.exports = {
  get,
  add,
  update,
  remove,
  count,
  quantities,
  lines: readLines,
  clear,
};
