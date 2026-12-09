'use strict';

const { query } = require('../config/db');

function runner(client) {
  return client || { query };
}

const STAFF_FROM = `
  FROM orders o
  LEFT JOIN payments p ON p.order_id = o.id
  LEFT JOIN deliveries d ON d.order_id = o.id
  LEFT JOIN users c ON c.id = d.courier_id
  LEFT JOIN branches b ON b.id = o.branch_id
`;

const STAFF_COLUMNS = `
  o.id, o.folio, o.customer_name, o.customer_email, o.customer_phone,
  o.delivery_type, o.status, o.subtotal, o.discount_total, o.total,
  o.created_at, o.accepted_at, o.delivered_at, o.pickup_at, o.branch_id,
  b.name AS branch_name,
  p.method AS payment_method, p.status AS payment_status,
  d.courier_id, d.status AS delivery_status, d.assigned_at,
  c.full_name AS courier_name,
  (SELECT count(*)::int FROM order_items oi WHERE oi.order_id = o.id) AS item_count
`;

function buildStaffFilters({
  statuses = [],
  search = '',
  deliveryType = '',
  courierId = null,
} = {}) {
  const values = [];
  const conditions = [];

  if (Array.isArray(statuses) && statuses.length > 0) {
    values.push(statuses);
    conditions.push(`o.status = ANY($${values.length}::text[])`);
  }

  if (deliveryType === 'domicilio' || deliveryType === 'recogida') {
    values.push(deliveryType);
    conditions.push(`o.delivery_type = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    const index = values.length;
    conditions.push(
      `(o.folio ILIKE $${index}
        OR o.customer_name ILIKE $${index}
        OR o.customer_email ILIKE $${index}
        OR o.customer_phone ILIKE $${index})`,
    );
  }

  if (courierId) {
    values.push(courierId);
    conditions.push(`d.courier_id = $${values.length}`);
  }

  return {
    values,
    where: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
  };
}

async function listForStaff({
  statuses = [],
  search = '',
  deliveryType = '',
  courierId = null,
  page = 1,
  perPage = 15,
} = {}) {
  const { values, where } = buildStaffFilters({
    statuses,
    search,
    deliveryType,
    courierId,
  });
  const offset = (page - 1) * perPage;

  const { rows } = await query(
    `SELECT ${STAFF_COLUMNS}
       ${STAFF_FROM}
       ${where}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    [...values, perPage, offset],
  );

  return rows;
}

async function listForUser(userId, { client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT o.folio, o.created_at, o.delivery_type, o.status, o.total,
            p.method AS payment_method, p.status AS payment_status,
            (SELECT count(*)::int
               FROM order_items oi
              WHERE oi.order_id = o.id) AS item_count
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
      WHERE o.user_id = $1
      ORDER BY o.created_at DESC, o.id DESC`,
    [userId],
  );

  return rows;
}

async function countForStaff({
  statuses = [],
  search = '',
  deliveryType = '',
  courierId = null,
} = {}) {
  const { values, where } = buildStaffFilters({
    statuses,
    search,
    deliveryType,
    courierId,
  });

  const { rows } = await query(
    `SELECT count(*)::int AS total
       ${STAFF_FROM}
       ${where}`,
    values,
  );

  return rows[0].total;
}

async function countByStatus({
  search = '',
  deliveryType = '',
  courierId = null,
} = {}) {
  const { values, where } = buildStaffFilters({
    search,
    deliveryType,
    courierId,
  });

  const { rows } = await query(
    `SELECT o.status, count(*)::int AS total
       ${STAFF_FROM}
       ${where}
      GROUP BY o.status`,
    values,
  );

  return Object.fromEntries(rows.map((row) => [row.status, row.total]));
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
    `SELECT p.id, p.method, p.status, p.amount, p.transfer_reference,
            p.validated_by, p.validated_at, p.created_at, p.updated_at,
            u.full_name AS validated_by_name
       FROM payments p
       LEFT JOIN users u ON u.id = p.validated_by
      WHERE p.order_id = $1
      LIMIT 1`,
    [order.id],
  );

  const delivery = await db.query(
    `SELECT d.id, d.courier_id, d.status, d.assigned_at, d.delivered_at,
            d.notes, d.created_at, d.updated_at,
            u.full_name AS courier_name
       FROM deliveries d
       LEFT JOIN users u ON u.id = d.courier_id
      WHERE d.order_id = $1
      LIMIT 1`,
    [order.id],
  );

  const history = await db.query(
    `SELECT h.id, h.previous_status, h.new_status, h.changed_by, h.note,
            h.created_at, u.full_name AS changed_by_name
       FROM order_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
      WHERE h.order_id = $1
      ORDER BY h.created_at ASC, h.id ASC`,
    [order.id],
  );

  return {
    order,
    items: items.rows,
    payment: payment.rows[0] || null,
    delivery: delivery.rows[0] || null,
    history: history.rows,
  };
}

async function lockByFolio(client, folio) {
  const { rows } = await client.query(
    'SELECT * FROM orders WHERE folio = $1 LIMIT 1 FOR UPDATE',
    [folio],
  );

  return rows[0] || null;
}

async function listItems(client, orderId) {
  const { rows } = await client.query(
    `SELECT id, product_id, product_name, unit_price, unit_discount_percent,
            quantity, line_total
       FROM order_items
      WHERE order_id = $1
      ORDER BY id ASC`,
    [orderId],
  );

  return rows;
}

async function findPaymentForUpdate(client, orderId) {
  const { rows } = await client.query(
    `SELECT id, order_id, method, status, amount, transfer_reference,
            validated_by, validated_at
       FROM payments
      WHERE order_id = $1
      LIMIT 1
      FOR UPDATE`,
    [orderId],
  );

  return rows[0] || null;
}

async function findDeliveryForUpdate(client, orderId) {
  const { rows } = await client.query(
    `SELECT id, order_id, courier_id, status, assigned_at, delivered_at
       FROM deliveries
      WHERE order_id = $1
      LIMIT 1
      FOR UPDATE`,
    [orderId],
  );

  return rows[0] || null;
}

async function updateStatus(
  client,
  { orderId, fromStatus, toStatus, markAccepted = false, markDelivered = false },
) {
  const { rows } = await client.query(
    `UPDATE orders
        SET status = $3,
            accepted_at = CASE WHEN $4 THEN now() ELSE accepted_at END,
            delivered_at = CASE WHEN $5 THEN now() ELSE delivered_at END
      WHERE id = $1
        AND status = $2
      RETURNING *`,
    [orderId, fromStatus, toStatus, markAccepted, markDelivered],
  );

  return rows[0] || null;
}

async function updatePaymentStatus(client, paymentId, status, validatedBy) {
  const { rows } = await client.query(
    `UPDATE payments
        SET status = $2,
            validated_by = $3,
            validated_at = now()
      WHERE id = $1
        AND status = 'pending'
      RETURNING *`,
    [paymentId, status, validatedBy],
  );

  return rows[0] || null;
}

async function upsertDelivery(client, { orderId, courierId }) {
  const { rows } = await client.query(
    `INSERT INTO deliveries (order_id, courier_id, status, assigned_at)
     VALUES ($1, $2, 'assigned', now())
     ON CONFLICT (order_id) DO UPDATE
        SET courier_id = EXCLUDED.courier_id,
            status = 'assigned',
            assigned_at = now(),
            delivered_at = NULL
     RETURNING *`,
    [orderId, courierId],
  );

  return rows[0];
}

async function updateDeliveryStatus(client, orderId, status) {
  const { rows } = await client.query(
    `UPDATE deliveries
        SET status = $2::varchar,
            delivered_at = CASE WHEN $2::varchar = 'delivered' THEN now() ELSE delivered_at END
      WHERE order_id = $1
      RETURNING *`,
    [orderId, status],
  );

  return rows[0] || null;
}

module.exports = {
  create,
  addItems,
  addPayment,
  addHistory,
  findByFolio,
  listForUser,
  listForStaff,
  countForStaff,
  countByStatus,
  lockByFolio,
  listItems,
  findPaymentForUpdate,
  findDeliveryForUpdate,
  updateStatus,
  updatePaymentStatus,
  upsertDelivery,
  updateDeliveryStatus,
};
