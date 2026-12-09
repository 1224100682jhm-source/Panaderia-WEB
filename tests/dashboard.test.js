'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');
const ReportService = require('../src/services/ReportService');

const DEMO_PASSWORD = 'panaderia_dev_only';
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const EMAIL_PREFIX = `dashboard-qa-${RUN_ID}`;
const REPORT_NOW = '2001-02-03T18:00:00.000Z'; // 12:00 en America/Mexico_City
const REPORT_CREATED_AT = '2001-02-03T18:00:00.000Z';
const EMPTY_NOW = '2001-02-04T18:00:00.000Z';

let server;
let base;
let sequence = 0;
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

async function createFixture({
  status = 'entregado',
  paymentStatus = 'validated',
  quantity = 1,
  productName = `Producto Dashboard QA ${RUN_ID}`,
  unitPrice = 10,
} = {}) {
  sequence += 1;
  const folio = `DASH-${RUN_ID}-${String(sequence).padStart(4, '0')}`;
  const token = crypto.randomBytes(32).toString('hex');
  const total = unitPrice * quantity;
  const email = `${EMAIL_PREFIX}-${sequence}@example.com`;

  const { rows } = await query(
    `INSERT INTO orders
       (folio, public_token, customer_name, customer_email, customer_phone,
        delivery_type, address_line, address_number, neighborhood, postal_code,
        status, subtotal, discount_total, total, accepted_at, delivered_at,
        created_at)
     VALUES ($1, $2, 'Cliente Dashboard QA', $3, '4181234567',
             'domicilio', 'Calle QA', '100', 'Centro', '37800',
             $4::varchar, $5, 0, $5,
             CASE WHEN $4::varchar = 'recibido' THEN NULL ELSE $6::timestamptz END,
             CASE WHEN $4::varchar = 'entregado' THEN $6::timestamptz ELSE NULL END,
             $6::timestamptz)
     RETURNING *`,
    [folio, token, email, status, total, REPORT_CREATED_AT],
  );
  const order = rows[0];

  await query(
    `INSERT INTO order_items
       (order_id, product_id, product_name, unit_price, unit_discount_percent,
        quantity, line_total)
     VALUES ($1, NULL, $2, $3, 0, $4, $5)`,
    [order.id, productName, unitPrice, quantity, total],
  );

  await query(
    `INSERT INTO payments
       (order_id, method, status, amount, validated_at)
     VALUES ($1, 'terminal', $2::varchar, $3,
             CASE WHEN $2::varchar = 'validated' THEN $4::timestamptz ELSE NULL END)`,
    [order.id, paymentStatus, total, REPORT_CREATED_AT],
  );

  return { ...order, folio, email, productName, quantity, total };
}

function adminViewer() {
  return { id: 1, role: 'administrador' };
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await query('DELETE FROM orders WHERE customer_email LIKE $1', [
    `${EMAIL_PREFIX}-%@example.com`,
  ]);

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

test('El dashboard solo lo consulta el administrador', async () => {
  const anonymous = new HttpClient();
  const anonymousResponse = await anonymous.get('/admin');
  assert.equal(anonymousResponse.status, 302);
  assert.equal(
    anonymousResponse.headers.get('location'),
    '/iniciar-sesion?returnTo=%2Fadmin',
  );

  for (const email of [
    'cliente@panaderia.local',
    'empleado@panaderia.local',
    'cocina@panaderia.local',
    'repartidor@panaderia.local',
  ]) {
    const client = await loginAs(email);
    const response = await client.get('/admin');
    assert.equal(response.status, 403, `${email} no debe abrir el dashboard.`);
    assert.match(await response.text(), /Sin permiso/);
  }

  const admin = await loginAs('admin@panaderia.local');
  const response = await admin.get('/admin');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Dashboard/);
  assert.match(html, /Productos más vendidos/);
  assert.match(html, /Actividad por hora/);
  assert.match(html, /Hora de mayor actividad/);
  assert.match(html, /href="\/admin\?periodo=semana"/);
  assert.ok(!html.includes('$12,480'), 'No debe mostrar cifras fijas de la maqueta.');

  const sidebarPaths = [
    '/admin',
    '/admin/pedidos',
    '/admin/productos',
    '/admin/categorias',
    '/admin/precios',
    '/admin/promociones',
    '/admin/inventario',
    '/admin/personal',
  ];

  for (const path of sidebarPaths) {
    assert.ok(
      html.includes(`href="${path}"`),
      `El menú lateral debe enlazar a ${path}.`,
    );
  }

  assert.ok(html.includes('data-sidebar-toggle'));
  assert.ok(html.includes('aria-controls="staff-mobile-menu"'));
  assert.ok(!html.includes('data-user-menu-toggle'));
  assert.ok(!html.includes('href="/mi-perfil"'));

  for (const path of sidebarPaths) {
    const page = await admin.get(path);
    assert.equal(page.status, 200, `${path} debe responder 200.`);
    const pageHtml = await page.text();

    assert.match(
      pageHtml,
      new RegExp(`href="${path}"[^>]*aria-current="page"`),
      `El menú lateral debe marcar ${path} como activo.`,
    );
    assert.ok(
      !pageHtml.includes('class="site-header'),
      `${path} no debe mostrar el encabezado público.`,
    );
    assert.ok(
      !pageHtml.includes('data-user-menu-toggle'),
      `${path} no debe mostrar el menú de perfil del cliente.`,
    );
    assert.ok(
      !pageHtml.includes('href="/mi-perfil"'),
      `${path} no debe enlazar al perfil del cliente.`,
    );
  }
});

test('ReportService calcula ventas, ingresos, unidades, productos y hora pico', async () => {
  const empty = await ReportService.summary({
    period: 'dia',
    viewer: adminViewer(),
    now: REPORT_NOW,
  });
  assert.equal(empty.sales, 0);
  assert.equal(empty.revenue, 0);
  assert.equal(empty.units, 0);
  assert.equal(empty.peakHour, null);
  assert.deepEqual(empty.topProducts, []);
  assert.deepEqual(empty.hourlyActivity, []);

  await createFixture({
    status: 'entregado',
    paymentStatus: 'validated',
    quantity: 3,
    productName: `Concha Dashboard QA ${RUN_ID}`,
  });
  await createFixture({
    status: 'entregado',
    paymentStatus: 'pending',
    quantity: 2,
    productName: `Baguette Dashboard QA ${RUN_ID}`,
  });
  await createFixture({
    status: 'recibido',
    paymentStatus: 'validated',
    quantity: 5,
    productName: `Pastel Dashboard QA ${RUN_ID}`,
  });

  const summary = await ReportService.summary({
    period: 'dia',
    viewer: adminViewer(),
    now: REPORT_NOW,
  });

  assert.equal(summary.sales, 2, 'Solo cuentan pedidos entregados.');
  assert.equal(summary.units, 5, 'Solo cuentan unidades de pedidos entregados.');
  assert.equal(summary.revenue, 30, 'Solo cuentan pagos validados.');
  assert.equal(summary.averageTicket, 15);
  assert.equal(summary.topProducts.length, 2);
  assert.equal(summary.topProducts[0].name, `Concha Dashboard QA ${RUN_ID}`);
  assert.equal(summary.topProducts[0].units, 3);
  assert.equal(summary.topProducts[0].revenue, 30);
  assert.equal(summary.hourlyActivity.length, 24);
  assert.equal(summary.hourlyActivity[12].orders, 2);
  assert.equal(summary.peakHour.hour, 12);
  assert.equal(summary.peakHour.orders, 2);
  assert.equal(summary.peakHour.label, '12:00–13:00');
  assert.equal(summary.periodLabel, 'Día');
  assert.equal(summary.hasData, true);

  const week = await ReportService.summary({
    period: 'semana',
    viewer: adminViewer(),
    now: REPORT_NOW,
  });
  assert.equal(week.sales, 2);
  assert.equal(week.revenue, 30);

  const nextDay = await ReportService.summary({
    period: 'dia',
    viewer: adminViewer(),
    now: EMPTY_NOW,
  });
  assert.equal(nextDay.sales, 0);
  assert.equal(nextDay.revenue, 0);
  assert.equal(nextDay.units, 0);
  assert.deepEqual(nextDay.topProducts, []);
  assert.deepEqual(nextDay.hourlyActivity, []);
});

test('ReportService valida periodo y permisos', async () => {
  await assert.rejects(
    () => ReportService.summary({ period: 'anio', viewer: adminViewer() }),
    (error) => error.code === 'INVALID_PERIOD' && error.status === 400,
  );

  await assert.rejects(
    () =>
      ReportService.summary({
        period: 'dia',
        viewer: { id: 2, role: 'empleado' },
      }),
    (error) => error.code === 'FORBIDDEN' && error.status === 403,
  );
});

test('Los periodos del dashboard y las páginas integradas responden', async () => {
  const admin = await loginAs('admin@panaderia.local');

  for (const path of [
    '/admin',
    '/admin?periodo=dia',
    '/admin?periodo=semana',
    '/admin?periodo=mes',
    '/admin?periodo=otro',
  ]) {
    const response = await admin.get(path);
    assert.equal(response.status, 200, `${path} debe responder 200.`);
  }

  for (const path of [
    '/admin/pedidos',
    '/admin/productos',
    '/admin/categorias',
    '/admin/precios',
    '/admin/promociones',
    '/admin/inventario',
    '/admin/personal',
  ]) {
    const response = await admin.get(path);
    assert.equal(response.status, 200, `${path} debe responder 200.`);
  }

  for (const email of [
    'empleado@panaderia.local',
    'cocina@panaderia.local',
    'repartidor@panaderia.local',
  ]) {
    const staff = await loginAs(email);
    const response = await staff.get('/admin/pedidos');
    assert.equal(response.status, 200, `${email} debe consultar pedidos.`);
  }

  const anonymous = new HttpClient();
  for (const path of [
    '/',
    '/catalogo',
    '/categorias',
    '/promociones',
    '/carrito',
    '/iniciar-sesion',
    '/crear-cuenta',
  ]) {
    const response = await anonymous.get(path);
    assert.equal(response.status, 200, `${path} debe responder 200.`);
  }

  const missing = await anonymous.get('/ruta-que-no-existe');
  assert.equal(missing.status, 404);
  const missingHtml = await missing.text();
  assert.match(missingHtml, /Página no encontrada/);
  assert.match(missingHtml, /Volver al inicio/);
});
