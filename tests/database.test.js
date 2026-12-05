'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { pool, query, checkConnection } = require('../src/config/db');

test.after(async () => {
  await pool.end();
});

test('PostgreSQL conecta y el seed contiene roles, catálogo y sucursal', async () => {
  const connection = await checkConnection();

  assert.ok(connection.database);
  assert.ok(connection.user);
  assert.ok(connection.server_time instanceof Date);

  const roles = await query('SELECT slug FROM roles ORDER BY slug');
  assert.deepEqual(
    roles.rows.map((row) => row.slug),
    ['administrador', 'cliente', 'cocina', 'empleado', 'repartidor'],
  );

  const products = await query(
    `SELECT p.name, p.stock, p.min_stock, c.name AS category
       FROM products p
       JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = true
      ORDER BY p.sku`,
  );

  assert.equal(products.rowCount, 5);
  for (const product of products.rows) {
    assert.equal(product.stock, 20);
    assert.equal(product.min_stock, 5);
    assert.ok(product.category);
  }

  const branch = await query(
    `SELECT name, address, schedule
       FROM branches
      WHERE name = 'Sucursal Demo'`,
  );

  assert.equal(branch.rowCount, 1);
  assert.match(branch.rows[0].address, /Av\. Hidalgo 123/);
  assert.equal(branch.rows[0].schedule.monday.open, '08:00');
  assert.equal(branch.rows[0].schedule.saturday.close, '20:00');
  assert.equal(branch.rows[0].schedule.sunday, null);

  const settings = await query(
    `SELECT value->>'transfer_instructions' AS instructions
       FROM settings
      WHERE key = 'payments'`,
  );

  assert.match(settings.rows[0].instructions, /No transfieras dinero real/);

  const sessionTable = await query(
    `SELECT to_regclass('public.session') AS table_name`,
  );
  assert.equal(sessionTable.rows[0].table_name, 'session');

  const migrations = await query(
    `SELECT name FROM pgmigrations ORDER BY run_on`,
  );
  assert.deepEqual(
    migrations.rows.map((row) => row.name),
    [
      '1796342400000_initial-schema',
      '1796342401000_session-table',
    ],
  );

  const password = await query(
    `SELECT password_hash FROM users WHERE email = 'cliente@panaderia.local'`,
  );

  assert.match(password.rows[0].password_hash, /^\$2[aby]\$/);
  assert.notEqual(password.rows[0].password_hash, 'panaderia_dev_only');
});

test('Crea un pedido, detalle, pago e historial en una transacción reversible', async () => {
  const client = await pool.connect();
  const folio = `T${Date.now().toString(36).toUpperCase()}${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;
  const publicToken = crypto.randomBytes(32).toString('hex');
  let transactionOpen = false;

  try {
    const branch = await client.query(
      `SELECT id FROM branches WHERE name = 'Sucursal Demo'`,
    );
    const product = await client.query(
      `SELECT id, name, base_price
         FROM products
        WHERE sku = 'PD-001'`,
    );
    const employee = await client.query(
      `SELECT id FROM users WHERE email = 'empleado@panaderia.local'`,
    );

    assert.equal(branch.rowCount, 1);
    assert.equal(product.rowCount, 1);
    assert.equal(employee.rowCount, 1);

    const unitPrice = 7.5;
    const quantity = 2;
    const subtotal = 30;
    const discountTotal = 15;
    const total = 15;

    await client.query('BEGIN');
    transactionOpen = true;

    const order = await client.query(
      `INSERT INTO orders
         (folio, public_token, user_id, customer_name, customer_email, customer_phone,
          delivery_type, branch_id, pickup_at, status, subtotal, discount_total, total)
       VALUES ($1, $2, NULL, 'Cliente de prueba', 'prueba@panaderia.local', '4181234567',
               'recogida', $3, now() + interval '2 hours', 'recibido', $4, $5, $6)
       RETURNING id, folio, status`,
      [folio, publicToken, branch.rows[0].id, subtotal, discountTotal, total],
    );

    assert.equal(order.rows[0].folio, folio);
    assert.equal(order.rows[0].status, 'recibido');

    await client.query(
      `INSERT INTO order_items
         (order_id, product_id, product_name, unit_price, unit_discount_percent, quantity, line_total)
       VALUES ($1, $2, $3, $4, 50, $5, $6)`,
      [
        order.rows[0].id,
        product.rows[0].id,
        product.rows[0].name,
        unitPrice,
        quantity,
        unitPrice * quantity,
      ],
    );

    await client.query(
      `INSERT INTO payments
         (order_id, method, status, amount, transfer_reference)
       VALUES ($1, 'terminal', 'pending', $2, NULL)`,
      [order.rows[0].id, total],
    );

    await client.query(
      `INSERT INTO order_status_history
         (order_id, previous_status, new_status, changed_by, note)
       VALUES ($1, NULL, 'recibido', $2, 'Prueba de creación transaccional')`,
      [order.rows[0].id, employee.rows[0].id],
    );

    const detail = await client.query(
      `SELECT o.folio, o.total, oi.product_name, oi.quantity, oi.line_total,
              p.method, p.status AS payment_status, h.new_status
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         JOIN payments p ON p.order_id = o.id
         JOIN order_status_history h ON h.order_id = o.id
        WHERE o.folio = $1`,
      [folio],
    );

    assert.equal(detail.rowCount, 1);
    assert.equal(detail.rows[0].product_name, 'Concha de vainilla');
    assert.equal(detail.rows[0].quantity, 2);
    assert.equal(detail.rows[0].line_total, '15.00');
    assert.equal(detail.rows[0].method, 'terminal');
    assert.equal(detail.rows[0].payment_status, 'pending');
    assert.equal(detail.rows[0].new_status, 'recibido');

    await client.query('ROLLBACK');
    transactionOpen = false;

    const afterRollback = await client.query(
      'SELECT 1 FROM orders WHERE folio = $1',
      [folio],
    );
    assert.equal(afterRollback.rowCount, 0);
  } finally {
    if (transactionOpen) {
      await client.query('ROLLBACK').catch(() => {});
    }
    client.release();
  }
});
