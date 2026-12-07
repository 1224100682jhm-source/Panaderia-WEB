'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

const DEMO_PASSWORD = 'panaderia_dev_only';
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const EMAIL_PREFIX = `ops-qa-${RUN_ID}`;
const SKU = 'PD-005';

let server;
let base;
let sequence = 0;
let product;
let branch;
let users = {};
const sessionIds = new Set();

class HttpClient {
  constructor() {
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }

  storeCookies(response) {
    const headers =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [response.headers.get('set-cookie')].filter(Boolean);

    for (const header of headers) {
      const pair = header.split(';')[0];
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired =
        /Max-Age=0(?:[;\s]|$)/i.test(header) ||
        /Expires=Thu, 01 Jan 1970/i.test(header);

      if (expired) {
        this.cookies.delete(name);
        continue;
      }

      this.cookies.set(name, value);

      if (name === 'panaderia.sid') {
        const decoded = decodeURIComponent(value);
        if (decoded.startsWith('s:')) {
          sessionIds.add(decoded.slice(2).split('.')[0]);
        }
      }
    }
  }

  async request(path, options = {}) {
    const headers = new Headers(options.headers || {});

    if (!headers.has('Origin')) {
      headers.set('Origin', base);
    }

    const cookie = this.cookieHeader();
    if (cookie) {
      headers.set('Cookie', cookie);
    }

    const response = await fetch(`${base}${path}`, {
      redirect: 'manual',
      ...options,
      headers,
    });

    this.storeCookies(response);
    return response;
  }

  get(path) {
    return this.request(path);
  }

  async csrfToken() {
    // Las pruebas obtienen el token de una página real, igual que el navegador.
    const loginPage = await this.get('/iniciar-sesion');

    if (loginPage.status === 200) {
      const match = /name="_csrf" value="([^"]+)"/.exec(
        await loginPage.text(),
      );

      if (match) {
        return match[1];
      }
    }

    const home = await this.get('/');
    const match = /name="_csrf" value="([^"]+)"/.exec(await home.text());
    assert.ok(match, 'La página debe incluir un token CSRF.');
    return match[1];
  }

  async post(path, data = {}, headers = {}) {
    const token = await this.csrfToken();

    return this.request(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-CSRF-Token': token,
        ...headers,
      },
      body: new URLSearchParams(data || {}).toString(),
    });
  }
}

async function loginAs(email) {
  const client = new HttpClient();
  const response = await client.post('/iniciar-sesion', {
    email,
    password: DEMO_PASSWORD,
  });
  assert.equal(response.status, 302, `El acceso de ${email} debió redirigir.`);
  return client;
}

function folioUrl(folio) {
  return encodeURIComponent(folio);
}

async function setStock(stock) {
  await query('UPDATE products SET stock = $2 WHERE sku = $1', [SKU, stock]);
}

async function getStock() {
  const { rows } = await query('SELECT stock FROM products WHERE sku = $1', [
    SKU,
  ]);
  return Number(rows[0].stock);
}

async function createOrderFixture({
  deliveryType = 'domicilio',
  status = 'recibido',
  method = 'transferencia',
  paymentStatus = 'pending',
  quantity = 1,
  courierId = null,
} = {}) {
  sequence += 1;
  const folio = `OPS-${RUN_ID}-${String(sequence).padStart(4, '0')}`;
  const token = crypto.randomBytes(32).toString('hex');
  const total = Number(product.base_price) * quantity;
  const isPickup = deliveryType === 'recogida';
  const email = `${EMAIL_PREFIX}-${sequence}@example.com`;

  const { rows } = await query(
    `INSERT INTO orders
       (folio, public_token, customer_name, customer_email, customer_phone,
        delivery_type, address_line, address_number, neighborhood, postal_code,
        branch_id, pickup_at, status, subtotal, discount_total, total,
        accepted_at, delivered_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::varchar, $14,
             0, $14,
             CASE WHEN $13::varchar = 'recibido' THEN NULL ELSE now() END,
             CASE WHEN $13::varchar = 'entregado' THEN now() ELSE NULL END)
     RETURNING *`,
    [
      folio,
      token,
      'Cliente Operación QA',
      email,
      '4181234567',
      deliveryType,
      isPickup ? null : 'Av. Hidalgo',
      isPickup ? null : '123',
      isPickup ? null : 'Centro',
      isPickup ? null : '37800',
      isPickup ? branch.id : null,
      isPickup ? new Date(Date.now() + 60 * 60 * 1000) : null,
      status,
      total,
    ],
  );
  const order = rows[0];

  await query(
    `INSERT INTO order_items
       (order_id, product_id, product_name, unit_price, unit_discount_percent,
        quantity, line_total)
     VALUES ($1, $2, $3, $4, 0, $5, $6)`,
    [
      order.id,
      product.id,
      product.name,
      product.base_price,
      quantity,
      total,
    ],
  );

  await query(
    `INSERT INTO payments
       (order_id, method, status, amount, transfer_reference, validated_at)
     VALUES ($1, $2, $3::varchar, $4, $5,
             CASE WHEN $3::varchar = 'validated' THEN now() ELSE NULL END)`,
    [
      order.id,
      method,
      paymentStatus,
      total,
      method === 'transferencia' ? `REF-${sequence}` : null,
    ],
  );

  await query(
    `INSERT INTO order_status_history
       (order_id, previous_status, new_status, changed_by, note)
     VALUES ($1, NULL, $2, NULL, 'Pedido de prueba de operación.')`,
    [order.id, status],
  );

  if (courierId && !isPickup) {
    await query(
      `INSERT INTO deliveries (order_id, courier_id, status, assigned_at)
       VALUES ($1, $2, 'assigned', now())`,
      [order.id, courierId],
    );
  }

  return { ...order, folio, email };
}

async function getOrder(folio) {
  const { rows } = await query(
    `SELECT o.*, p.status AS payment_status, p.method AS payment_method,
            d.courier_id, d.status AS delivery_status
       FROM orders o
       JOIN payments p ON p.order_id = o.id
       LEFT JOIN deliveries d ON d.order_id = o.id
      WHERE o.folio = $1`,
    [folio],
  );
  return rows[0] || null;
}

async function getPayment(folio) {
  const { rows } = await query(
    `SELECT p.*
       FROM payments p
       JOIN orders o ON o.id = p.order_id
      WHERE o.folio = $1`,
    [folio],
  );
  return rows[0] || null;
}

async function historyCount(folio) {
  const { rows } = await query(
    `SELECT count(*)::int AS total
       FROM order_status_history h
       JOIN orders o ON o.id = h.order_id
      WHERE o.folio = $1`,
    [folio],
  );
  return rows[0].total;
}

async function follow(client, location) {
  const response = await client.get(location);
  return { response, html: await response.text() };
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;

  const productResult = await query(
    'SELECT id, name, base_price FROM products WHERE sku = $1',
    [SKU],
  );
  product = productResult.rows[0];

  const branchResult = await query(
    "SELECT id FROM branches WHERE name = 'Sucursal Demo' LIMIT 1",
  );
  branch = branchResult.rows[0];

  const usersResult = await query(
    `SELECT u.id, u.email, r.slug AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.email = ANY($1::text[])`,
    [
      [
        'admin@panaderia.local',
        'empleado@panaderia.local',
        'cocina@panaderia.local',
        'repartidor@panaderia.local',
        'cliente@panaderia.local',
      ],
    ],
  );
  users = Object.fromEntries(
    usersResult.rows.map((row) => [row.role, String(row.id)]),
  );
});

test.beforeEach(async () => {
  await setStock(20);
});

test.after(async () => {
  await query('DELETE FROM orders WHERE customer_email LIKE $1', [
    `${EMAIL_PREFIX}-%@example.com`,
  ]);
  await setStock(20);

  if (sessionIds.size > 0) {
    await query('DELETE FROM session WHERE sid = ANY($1::text[])', [
      [...sessionIds],
    ]);
  }

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await pool.end();
});

test('Solo el personal accede a la operación de pedidos', async () => {
  const anonymous = new HttpClient();
  const anonymousResponse = await anonymous.get('/admin/pedidos');
  assert.equal(anonymousResponse.status, 302);
  assert.equal(
    anonymousResponse.headers.get('location'),
    '/iniciar-sesion?returnTo=%2Fadmin%2Fpedidos',
  );

  const client = await loginAs('cliente@panaderia.local');
  const clientResponse = await client.get('/admin/pedidos');
  assert.equal(clientResponse.status, 403);
  assert.match(await clientResponse.text(), /Sin permiso/);

  for (const email of [
    'empleado@panaderia.local',
    'cocina@panaderia.local',
    'repartidor@panaderia.local',
    'admin@panaderia.local',
  ]) {
    const staff = await loginAs(email);
    const response = await staff.get('/admin/pedidos');
    assert.equal(response.status, 200, `${email} debe consultar pedidos.`);
    assert.ok((await response.text()).includes('Pedidos'));
  }
});

test('La lista muestra pendientes, filtros y paginación segura', async () => {
  const received = await createOrderFixture({ status: 'recibido' });
  const delivered = await createOrderFixture({
    status: 'entregado',
    paymentStatus: 'validated',
  });
  const pickup = await createOrderFixture({
    deliveryType: 'recogida',
    status: 'en_preparacion',
    paymentStatus: 'validated',
  });

  const employee = await loginAs('empleado@panaderia.local');
  const active = await follow(employee, '/admin/pedidos');
  assert.equal(active.response.status, 200);
  assert.ok(active.html.includes(received.folio));
  assert.ok(active.html.includes(pickup.folio));
  assert.ok(!active.html.includes(delivered.folio));
  assert.ok(active.html.includes('Requieren atención'));

  const deliveredList = await follow(employee, '/admin/pedidos?estado=entregado');
  assert.equal(deliveredList.response.status, 200);
  assert.ok(deliveredList.html.includes(delivered.folio));
  assert.ok(!deliveredList.html.includes(received.folio));

  const pickupList = await follow(
    employee,
    '/admin/pedidos?entrega=recogida',
  );
  assert.ok(pickupList.html.includes(pickup.folio));
  assert.ok(!pickupList.html.includes(received.folio));

  const search = await follow(
    employee,
    `/admin/pedidos?q=${encodeURIComponent(received.folio)}`,
  );
  assert.ok(search.html.includes(received.folio));
  assert.ok(!search.html.includes(pickup.folio));

  const noResults = await follow(
    employee,
    '/admin/pedidos?q=NO-EXISTE-EN-LA-BASE',
  );
  assert.ok(
    noResults.html.includes('No se encontraron pedidos con esos filtros.'),
  );

  const safePage = await follow(employee, '/admin/pedidos?page=999');
  assert.equal(safePage.response.status, 200);
  assert.ok(safePage.html.includes('Mostrando'));
});

test('La transferencia se valida antes de preparar y el stock se descuenta al aceptar', async () => {
  const order = await createOrderFixture({
    status: 'recibido',
    method: 'transferencia',
    paymentStatus: 'pending',
    quantity: 2,
  });
  const employee = await loginAs('empleado@panaderia.local');
  const url = folioUrl(order.folio);

  assert.equal(await getStock(), 20);

  const blocked = await employee.post(`/admin/pedidos/${url}/estado`, {
    estado: 'en_preparacion',
  });
  assert.equal(blocked.status, 302);
  const blockedDetail = await follow(employee, blocked.headers.get('location'));
  assert.ok(
    blockedDetail.html.includes(
      'Valida la transferencia antes de iniciar la preparación.',
    ),
  );

  let stored = await getOrder(order.folio);
  assert.equal(stored.status, 'recibido');
  assert.equal(stored.accepted_at, null);
  assert.equal(await getStock(), 20);

  const validated = await employee.post(`/admin/pedidos/${url}/pago/validar`);
  assert.equal(validated.status, 302);

  const payment = await getPayment(order.folio);
  assert.equal(payment.status, 'validated');
  assert.equal(String(payment.validated_by), users.empleado);
  assert.ok(payment.validated_at);

  const validatedDetail = await follow(
    employee,
    validated.headers.get('location'),
  );
  assert.ok(validatedDetail.html.includes('Pago validado manualmente'));

  const accepted = await employee.post(`/admin/pedidos/${url}/estado`, {
    estado: 'en_preparacion',
  });
  assert.equal(accepted.status, 302);

  stored = await getOrder(order.folio);
  assert.equal(stored.status, 'en_preparacion');
  assert.ok(stored.accepted_at);
  assert.equal(await getStock(), 18);

  const acceptedDetail = await follow(
    employee,
    accepted.headers.get('location'),
  );
  assert.ok(acceptedDetail.html.includes('Pedido aceptado'));
  assert.ok(acceptedDetail.html.includes('En preparación'));

  // Reenviar la aceptación no vuelve a descontar stock ni duplica historial.
  const historyBefore = await historyCount(order.folio);
  const repeated = await employee.post(`/admin/pedidos/${url}/estado`, {
    estado: 'en_preparacion',
  });
  assert.equal(repeated.status, 302);
  assert.equal((await getOrder(order.folio)).status, 'en_preparacion');
  assert.equal(await getStock(), 18);
  assert.equal(await historyCount(order.folio), historyBefore);
});

test('Cocina avanza la preparación, pero no valida pagos ni entrega', async () => {
  const order = await createOrderFixture({
    deliveryType: 'recogida',
    status: 'recibido',
    method: 'transferencia',
    paymentStatus: 'validated',
    quantity: 1,
  });
  const cocina = await loginAs('cocina@panaderia.local');
  const url = folioUrl(order.folio);

  const accepted = await cocina.post(`/admin/pedidos/${url}/estado`, {
    estado: 'en_preparacion',
  });
  assert.equal(accepted.status, 302);
  assert.equal((await getOrder(order.folio)).status, 'en_preparacion');
  assert.equal(await getStock(), 19);

  const ready = await cocina.post(`/admin/pedidos/${url}/estado`, {
    estado: 'listo_recoger',
  });
  assert.equal(ready.status, 302);
  assert.equal((await getOrder(order.folio)).status, 'listo_recoger');

  const forbiddenDelivery = await cocina.post(
    `/admin/pedidos/${url}/estado`,
    { estado: 'entregado' },
  );
  assert.equal(forbiddenDelivery.status, 403);
  assert.equal((await getOrder(order.folio)).status, 'listo_recoger');

  const pending = await createOrderFixture({
    deliveryType: 'recogida',
    status: 'recibido',
    method: 'terminal',
    paymentStatus: 'pending',
  });
  const forbiddenPayment = await cocina.post(
    `/admin/pedidos/${folioUrl(pending.folio)}/pago/validar`,
  );
  assert.equal(forbiddenPayment.status, 403);
  assert.equal((await getPayment(pending.folio)).status, 'pending');

  const forbiddenAssignment = await cocina.post(
    `/admin/pedidos/${folioUrl(pending.folio)}/repartidor`,
    { repartidorId: users.repartidor },
  );
  assert.equal(forbiddenAssignment.status, 403);

  const employee = await loginAs('empleado@panaderia.local');
  const delivered = await employee.post(`/admin/pedidos/${url}/estado`, {
    estado: 'entregado',
  });
  assert.equal(delivered.status, 302);

  const stored = await getOrder(order.folio);
  assert.equal(stored.status, 'entregado');
  assert.ok(stored.delivered_at);
});

test('Domicilio: asignación de repartidor y entregas propias', async () => {
  const assigned = await createOrderFixture({
    status: 'listo_despacho',
    paymentStatus: 'validated',
  });
  const unassigned = await createOrderFixture({
    status: 'listo_despacho',
    paymentStatus: 'validated',
  });

  const repartidor = await loginAs('repartidor@panaderia.local');
  const ownList = await follow(repartidor, '/admin/pedidos');
  assert.ok(!ownList.html.includes(assigned.folio));
  assert.ok(!ownList.html.includes(unassigned.folio));

  const hiddenDetail = await repartidor.get(
    `/admin/pedidos/${folioUrl(assigned.folio)}`,
  );
  assert.equal(hiddenDetail.status, 404);

  const hiddenTicket = await repartidor.get(
    `/ticket/${folioUrl(assigned.folio)}`,
  );
  assert.equal(hiddenTicket.status, 404);

  const employee = await loginAs('empleado@panaderia.local');
  const invalidCourier = await employee.post(
    `/admin/pedidos/${folioUrl(assigned.folio)}/repartidor`,
    { repartidorId: users.cliente },
  );
  assert.equal(invalidCourier.status, 302);
  assert.equal((await getOrder(assigned.folio)).courier_id, null);

  const assignedResponse = await employee.post(
    `/admin/pedidos/${folioUrl(assigned.folio)}/repartidor`,
    { repartidorId: users.repartidor },
  );
  assert.equal(assignedResponse.status, 302);

  const stored = await getOrder(assigned.folio);
  assert.equal(String(stored.courier_id), users.repartidor);
  assert.equal(stored.delivery_status, 'assigned');

  const assignedDetail = await follow(
    repartidor,
    `/admin/pedidos/${folioUrl(assigned.folio)}`,
  );
  assert.equal(assignedDetail.response.status, 200);
  assert.ok(assignedDetail.html.includes('Repartidor Demo'));
  assert.ok(assignedDetail.html.includes('Marcar en camino'));

  const assignedTicket = await repartidor.get(
    `/ticket/${folioUrl(assigned.folio)}`,
  );
  assert.equal(assignedTicket.status, 200);
  assert.ok((await assignedTicket.text()).includes(assigned.folio));

  const ownListAgain = await follow(repartidor, '/admin/pedidos');
  assert.ok(ownListAgain.html.includes(assigned.folio));
  assert.ok(!ownListAgain.html.includes(unassigned.folio));

  const onTheWay = await repartidor.post(
    `/admin/pedidos/${folioUrl(assigned.folio)}/estado`,
    { estado: 'en_camino' },
  );
  assert.equal(onTheWay.status, 302);

  let current = await getOrder(assigned.folio);
  assert.equal(current.status, 'en_camino');
  assert.equal(current.delivery_status, 'in_transit');

  const delivered = await repartidor.post(
    `/admin/pedidos/${folioUrl(assigned.folio)}/estado`,
    { estado: 'entregado' },
  );
  assert.equal(delivered.status, 302);

  current = await getOrder(assigned.folio);
  assert.equal(current.status, 'entregado');
  assert.ok(current.delivered_at);
  assert.equal(current.delivery_status, 'delivered');

  const reassign = await repartidor.post(
    `/admin/pedidos/${folioUrl(assigned.folio)}/repartidor`,
    { repartidorId: users.repartidor },
  );
  assert.equal(reassign.status, 403);

  const receivedAssigned = await createOrderFixture({
    status: 'recibido',
    paymentStatus: 'validated',
    courierId: users.repartidor,
  });
  const forbiddenAccept = await repartidor.post(
    `/admin/pedidos/${folioUrl(receivedAssigned.folio)}/estado`,
    { estado: 'en_preparacion' },
  );
  assert.equal(forbiddenAccept.status, 403);
  assert.equal((await getOrder(receivedAssigned.folio)).status, 'recibido');
});

test('Ningún pedido se entrega con pago pendiente, incluida la terminal', async () => {
  const order = await createOrderFixture({
    status: 'en_camino',
    method: 'terminal',
    paymentStatus: 'pending',
    courierId: users.repartidor,
  });
  const repartidor = await loginAs('repartidor@panaderia.local');
  const url = folioUrl(order.folio);

  const blocked = await repartidor.post(`/admin/pedidos/${url}/estado`, {
    estado: 'entregado',
  });
  assert.equal(blocked.status, 302);
  const blockedDetail = await follow(repartidor, blocked.headers.get('location'));
  assert.ok(
    blockedDetail.html.includes(
      'El pago debe estar validado antes de entregar el pedido.',
    ),
  );

  let stored = await getOrder(order.folio);
  assert.equal(stored.status, 'en_camino');
  assert.equal(stored.delivered_at, null);

  const employee = await loginAs('empleado@panaderia.local');
  const validated = await employee.post(`/admin/pedidos/${url}/pago/validar`);
  assert.equal(validated.status, 302);
  assert.equal((await getPayment(order.folio)).status, 'validated');

  const delivered = await repartidor.post(`/admin/pedidos/${url}/estado`, {
    estado: 'entregado',
  });
  assert.equal(delivered.status, 302);

  stored = await getOrder(order.folio);
  assert.equal(stored.status, 'entregado');
  assert.ok(stored.delivered_at);
});

test('Se rechazan transiciones fuera del flujo y pedidos sin stock suficiente', async () => {
  const received = await createOrderFixture({
    status: 'recibido',
    paymentStatus: 'validated',
  });
  const employee = await loginAs('empleado@panaderia.local');

  const invalidJump = await employee.post(
    `/admin/pedidos/${folioUrl(received.folio)}/estado`,
    { estado: 'entregado' },
  );
  assert.equal(invalidJump.status, 302);
  assert.equal((await getOrder(received.folio)).status, 'recibido');

  const invalidValue = await employee.post(
    `/admin/pedidos/${folioUrl(received.folio)}/estado`,
    { estado: 'cancelado' },
  );
  assert.equal(invalidValue.status, 302);
  assert.equal((await getOrder(received.folio)).status, 'recibido');

  const pickup = await createOrderFixture({
    deliveryType: 'recogida',
    status: 'en_preparacion',
    paymentStatus: 'validated',
  });
  const wrongReady = await employee.post(
    `/admin/pedidos/${folioUrl(pickup.folio)}/estado`,
    { estado: 'listo_despacho' },
  );
  assert.equal(wrongReady.status, 302);
  assert.equal((await getOrder(pickup.folio)).status, 'en_preparacion');

  const home = await createOrderFixture({
    status: 'en_preparacion',
    paymentStatus: 'validated',
  });
  const wrongPickup = await employee.post(
    `/admin/pedidos/${folioUrl(home.folio)}/estado`,
    { estado: 'listo_recoger' },
  );
  assert.equal(wrongPickup.status, 302);
  assert.equal((await getOrder(home.folio)).status, 'en_preparacion');

  await setStock(1);
  const noStock = await createOrderFixture({
    status: 'recibido',
    paymentStatus: 'validated',
    quantity: 2,
  });
  const insufficient = await employee.post(
    `/admin/pedidos/${folioUrl(noStock.folio)}/estado`,
    { estado: 'en_preparacion' },
  );
  assert.equal(insufficient.status, 302);

  const detail = await follow(employee, insufficient.headers.get('location'));
  assert.ok(detail.html.includes('No hay existencias suficientes de'));
  assert.equal((await getOrder(noStock.folio)).status, 'recibido');
  assert.equal(await getStock(), 1);

  const badFolio = await employee.post(
    '/admin/pedidos/NO-EXISTE-OPS/estado',
    { estado: 'en_preparacion' },
  );
  assert.equal(badFolio.status, 404);
});

test('El pago rechazado queda registrado y bloquea el pedido', async () => {
  const order = await createOrderFixture({
    status: 'recibido',
    method: 'transferencia',
    paymentStatus: 'pending',
  });
  const employee = await loginAs('empleado@panaderia.local');
  const url = folioUrl(order.folio);

  const rejected = await employee.post(`/admin/pedidos/${url}/pago/rechazar`);
  assert.equal(rejected.status, 302);

  const payment = await getPayment(order.folio);
  assert.equal(payment.status, 'rejected');
  assert.equal(String(payment.validated_by), users.empleado);
  assert.ok(payment.validated_at);

  const detail = await follow(employee, rejected.headers.get('location'));
  assert.ok(detail.html.includes('El pago fue rechazado'));
  assert.ok(detail.html.includes('Pago rechazado manualmente'));

  const revalidate = await employee.post(`/admin/pedidos/${url}/pago/validar`);
  assert.equal(revalidate.status, 302);
  assert.equal((await getPayment(order.folio)).status, 'rejected');

  const accepted = await employee.post(`/admin/pedidos/${url}/estado`, {
    estado: 'en_preparacion',
  });
  assert.equal(accepted.status, 302);
  assert.equal((await getOrder(order.folio)).status, 'recibido');
  assert.equal(await getStock(), 20);

  const cocina = await loginAs('cocina@panaderia.local');
  const forbiddenReject = await cocina.post(
    `/admin/pedidos/${folioUrl(
      (
        await createOrderFixture({
          status: 'recibido',
          paymentStatus: 'pending',
        })
      ).folio,
    )}/pago/rechazar`,
  );
  assert.equal(forbiddenReject.status, 403);
});
