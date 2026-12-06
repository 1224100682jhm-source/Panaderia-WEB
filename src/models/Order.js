'use strict';

const { query } = require('../config/db');

function runner(client) {
  return client || { query };
}

async function create(
  client,
  {
    folio,
    publicToken,
    userId,
    customerName,
    customerEmail,
    customerPhone,
    deliveryType,
    addressLine = null,
    addressNumber = null,
    addressInterior = null,
    neighborhood = null,
    postalCode = null,
    addressReferences = null,
    branchId = null,
    pickupAt = null,
    subtotal,
    discountTotal,
    total,
  },
) {
  const { rows } = await runner(client).query(
    `INSERT INTO orders
       (folio, public_token, user_id, customer_name, customer_email, customer_phone,
        delivery_type, address_line, address_number, address_interior, neighborhood,
        postal_code, address_references, branch_id, pickup_at, status,
        subtotal, discount_total, total)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
             'recibido', $16, $17, $18)
     RETURNING *`,
    [
      folio,
      publicToken,
      userId,
      customerName,
      customerEmail,
      customerPhone,
      deliveryType,
      addressLine,
      addressNumber,
      addressInterior,
      neighborhood,
      postalCode,
      addressReferences,
      branchId,
      pickupAt,
      subtotal,
      discountTotal,
      total,
    ],
  );

  return rows[0];
}

async function addItems(client, orderId, items) {
  for (const item of items) {
    await runner(client).query(
      `INSERT INTO order_items
         (order_id, product_id, product_name, unit_price, unit_discount_percent,
          quantity, line_total)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        orderId,
        item.productId,
        item.productName,
        item.unitPrice,
        item.unitDiscountPercent,
        item.quantity,
        item.lineTotal,
      ],
    );
  }
}

async function addPayment(
  client,
  { orderId, method, amount, transferReference = null },
) {
  const { rows } = await runner(client).query(
    `INSERT INTO payments
       (order_id, method, status, amount, transfer_reference)
     VALUES ($1, $2, 'pending', $3, $4)
     RETURNING *`,
    [orderId, method, amount, transferReference],
  );

  return rows[0];
}

async function addHistory(
  client,
  { orderId, previousStatus = null, newStatus, changedBy = null, note = null },
) {
  const { rows } = await runner(client).query(
    `INSERT INTO order_status_history
       (order_id, previous_status, new_status, changed_by, note)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [orderId, previousStatus, newStatus, changedBy, note],
  );

  return rows[0];
}

async function findByFolio(folio, { client = null } = {}) {
  const db = runner(client);
  const orderResult = await db.query(
    `SELECT o.*,
            b.name AS branch_name,
            b.address AS branch_address,
            b.phone AS branch_phone,
            b.schedule AS branch_schedule
       FROM orders o
       LEFT JOIN branches b ON b.id = o.branch_id
      WHERE o.folio = $1
      LIMIT 1`,
    [folio],
  );

  const order = orderResult.rows[0];

  if (!order) {
    return null;
  }

  const items = await db.query(
    `SELECT id, product_id, product_name, unit_price, unit_discount_percent,
            quantity, line_total
       FROM order_items
      WHERE order_id = $1
      ORDER BY id ASC`,
    [order.id],
  );

  const payment = await db.query(
    `SELECT id, method, status, amount, transfer_reference, validated_by,
            validated_at, created_at, updated_at
       FROM payments
      WHERE order_id = $1
      LIMIT 1`,
    [order.id],
  );

  const history = await db.query(
    `SELECT id, previous_status, new_status, changed_by, note, created_at
       FROM order_status_history
      WHERE order_id = $1
      ORDER BY created_at ASC, id ASC`,
    [order.id],
  );

  return {
    order,
    items: items.rows,
    payment: payment.rows[0] || null,
    history: history.rows,
  };
}

module.exports = {
  create,
  addItems,
  addPayment,
  addHistory,
  findByFolio,
};
