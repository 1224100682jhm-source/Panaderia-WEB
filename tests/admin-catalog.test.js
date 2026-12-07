'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

const DEMO_PASSWORD = 'panaderia_dev_only';
const ADMIN_EMAIL = 'admin@panaderia.local';
const EMPLOYEE_EMAIL = 'empleado@panaderia.local';
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const CATEGORY_NAME = `QA Categoría ${RUN_ID}`;
const SKU = `QA-${RUN_ID}`.toUpperCase();
const PROMOTION_NAME = `QA Promoción ${RUN_ID}`;
const INGREDIENT_NAME = `QA Insumo ${RUN_ID}`;

let server;
let base;
let admin;
let employee;
let categoryId;
let productId;
let promotionId;
let ingredientId;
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

function localDateTime(offsetMs) {
  const date = new Date(Date.now() + offsetMs);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function productPayload(overrides = {}) {
  return {
    sku: SKU,
    name: 'Producto de prueba QA',
    description: 'Producto creado por las pruebas de administración.',
    categoryId: String(categoryId),
    basePrice: '100',
    discountPercent: '15',
    stock: '5',
    minStock: '1',
    imageUrl: '',
    ...overrides,
  };
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  admin = await loginAs(ADMIN_EMAIL);
  employee = await loginAs(EMPLOYEE_EMAIL);
});

test.after(async () => {
  await query(
    `DELETE FROM inventory_movements
      WHERE ingredient_id IN (SELECT id FROM ingredients WHERE name = $1)`,
    [INGREDIENT_NAME],
  );
  await query('DELETE FROM ingredients WHERE name = $1', [INGREDIENT_NAME]);
  await query(
    'DELETE FROM promotions WHERE name = $1 OR product_id IN (SELECT id FROM products WHERE sku = $2)',
    [PROMOTION_NAME, SKU],
  );
  await query('DELETE FROM products WHERE sku = $1', [SKU]);
  await query('DELETE FROM categories WHERE name = $1', [CATEGORY_NAME]);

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

test('El módulo de catálogo e inventario está reservado al administrador', async () => {
  const anonymous = new HttpClient();
  const anonymousResponse = await anonymous.get('/admin/productos');
  assert.equal(anonymousResponse.status, 302);
  assert.match(
    anonymousResponse.headers.get('location') || '',
    /^\/iniciar-sesion/,
  );

  const forbidden = await employee.get('/admin/productos');
  assert.equal(forbidden.status, 403);
  assert.match(await forbidden.text(), /no tiene permiso/i);

  for (const path of [
    '/admin/productos',
    '/admin/categorias',
    '/admin/precios',
    '/admin/promociones',
    '/admin/inventario',
  ]) {
    const response = await admin.get(path);
    assert.equal(response.status, 200, `${path} debe abrir para el administrador.`);
  }
});

test('El administrador crea categorías con validación y nombres únicos', async () => {
  const created = await admin.post('/admin/categorias', {
    name: CATEGORY_NAME,
    description: 'Categoría temporal de pruebas.',
  });
  assert.equal(created.status, 302);
  assert.equal(created.headers.get('location'), '/admin/categorias');

  const { rows } = await query(
    'SELECT id FROM categories WHERE name = $1',
    [CATEGORY_NAME],
  );
  assert.equal(rows.length, 1);
  categoryId = Number(rows[0].id);

  const duplicate = await admin.post('/admin/categorias', {
    name: CATEGORY_NAME.toLowerCase(),
    description: '',
  });
  assert.equal(duplicate.status, 409);
  assert.match(await duplicate.text(), /Ya existe una categoría/i);

  const invalid = await admin.post('/admin/categorias', {
    name: 'A',
    description: '',
  });
  assert.equal(invalid.status, 400);
  assert.match(await invalid.text(), /entre 2 y 80 caracteres/i);
});

test('Crear y editar productos actualiza el catálogo y la disponibilidad pública', async () => {
  const created = await admin.post('/admin/productos', await productPayload());
  assert.equal(created.status, 302);
  assert.equal(created.headers.get('location'), '/admin/productos');

  const { rows } = await query(
    'SELECT id, base_price, discount_percent, stock FROM products WHERE sku = $1',
    [SKU],
  );
  assert.equal(rows.length, 1);
  productId = Number(rows[0].id);
  assert.equal(Number(rows[0].stock), 5);

  let detail = await admin.get(`/producto/${productId}`);
  assert.equal(detail.status, 200);
  let html = await detail.text();
  assert.ok(html.includes('Producto de prueba QA'));
  assert.ok(html.includes('$85.00'));
  assert.ok(html.includes('DISPONIBLE'));

  const zeroStock = await admin.post(
    `/admin/productos/${productId}`,
    await productPayload({ stock: '0' }),
  );
  assert.equal(zeroStock.status, 302);

  const catalog = await admin.get('/catalogo');
  assert.equal(catalog.status, 200);
  const catalogHtml = await catalog.text();
  assert.ok(catalogHtml.includes('Producto de prueba QA'));
  assert.ok(catalogHtml.includes('AGOTADO'));

  const cartAttempt = await admin.post('/carrito/items', {
    productId: String(productId),
    quantity: '1',
    returnTo: '/catalogo',
  });
  assert.equal(cartAttempt.status, 302);
  const afterCart = await admin.get('/catalogo');
  assert.match(await afterCart.text(), /agotado y no se puede agregar/i);

  const restored = await admin.post(
    `/admin/productos/${productId}`,
    await productPayload({ stock: '5' }),
  );
  assert.equal(restored.status, 302);

  detail = await admin.get(`/producto/${productId}`);
  html = await detail.text();
  assert.ok(html.includes('DISPONIBLE'));

  const invalidDiscount = await admin.post(
    `/admin/productos/${productId}`,
    await productPayload({ discountPercent: '101' }),
  );
  assert.equal(invalidDiscount.status, 400);
  assert.match(await invalidDiscount.text(), /entre 0 y 100/i);

  const duplicateSku = await admin.post('/admin/productos', {
    ...(await productPayload()),
    name: 'Otro producto QA',
  });
  assert.equal(duplicateSku.status, 409);
  assert.match(await duplicateSku.text(), /Ya existe un producto con ese SKU/i);
});

test('Precios y promociones respetan el mejor descuento sin acumularse', async () => {
  const priceUpdate = await admin.post(`/admin/precios/${productId}`, {
    basePrice: '120',
    discountPercent: '20',
  });
  assert.equal(priceUpdate.status, 302);
  assert.equal(priceUpdate.headers.get('location'), '/admin/precios');

  const { rows: priceRows } = await query(
    'SELECT base_price, discount_percent FROM products WHERE id = $1',
    [productId],
  );
  assert.equal(Number(priceRows[0].base_price), 120);
  assert.equal(Number(priceRows[0].discount_percent), 20);

  const invalidPrice = await admin.post(`/admin/precios/${productId}`, {
    basePrice: '120',
    discountPercent: '150',
  });
  assert.equal(invalidPrice.status, 400);

  const productUpdate = await admin.post(
    `/admin/productos/${productId}`,
    await productPayload({ basePrice: '120', discountPercent: '15', stock: '5' }),
  );
  assert.equal(productUpdate.status, 302);

  const created = await admin.post('/admin/promociones', {
    name: PROMOTION_NAME,
    description: 'Promoción temporal de pruebas.',
    discountPercent: '40',
    startsAt: localDateTime(-24 * 60 * 60 * 1000),
    endsAt: localDateTime(24 * 60 * 60 * 1000),
    targetType: 'producto',
    targetProductId: String(productId),
    targetCategoryId: String(categoryId),
  });
  assert.equal(created.status, 302);
  assert.equal(created.headers.get('location'), '/admin/promociones');

  const { rows: promotionRows } = await query(
    'SELECT id FROM promotions WHERE name = $1',
    [PROMOTION_NAME],
  );
  assert.equal(promotionRows.length, 1);
  promotionId = Number(promotionRows[0].id);

  const detail = await admin.get(`/producto/${productId}`);
  assert.equal(detail.status, 200);
  const html = await detail.text();
  assert.ok(html.includes('40%'));
  assert.ok(html.includes('$72.00'));
  assert.ok(!html.includes('$85.00'));

  const invalidDates = await admin.post('/admin/promociones', {
    name: `${PROMOTION_NAME} inválida`,
    description: '',
    discountPercent: '10',
    startsAt: localDateTime(24 * 60 * 60 * 1000),
    endsAt: localDateTime(-24 * 60 * 60 * 1000),
    targetType: 'producto',
    targetProductId: String(productId),
    targetCategoryId: String(categoryId),
  });
  assert.equal(invalidDates.status, 400);
  assert.match(await invalidDates.text(), /posterior a la fecha de inicio/i);

  const listing = await admin.get('/admin/promociones');
  assert.equal(listing.status, 200);
  assert.match(await listing.text(), new RegExp(PROMOTION_NAME));
});

test('El inventario registra movimientos, alerta bajos mínimos y valida cantidades', async () => {
  const created = await admin.post('/admin/inventario', {
    name: INGREDIENT_NAME,
    unit: 'kg',
    quantity: '10',
    minQuantity: '2',
  });
  assert.equal(created.status, 302);
  assert.equal(created.headers.get('location'), '/admin/inventario');

  const { rows } = await query(
    'SELECT id, quantity, unit FROM ingredients WHERE name = $1',
    [INGREDIENT_NAME],
  );
  assert.equal(rows.length, 1);
  ingredientId = Number(rows[0].id);
  assert.equal(Number(rows[0].quantity), 10);

  const { rows: initialMovements } = await query(
    `SELECT movement_type, quantity
       FROM inventory_movements
      WHERE ingredient_id = $1`,
    [ingredientId],
  );
  assert.equal(initialMovements.length, 1);
  assert.equal(initialMovements[0].movement_type, 'entrada');
  assert.equal(Number(initialMovements[0].quantity), 10);

  const output = await admin.post('/admin/inventario/movimientos', {
    ingredientId: String(ingredientId),
    type: 'salida',
    quantity: '1.5',
    reason: 'Consumo de prueba',
  });
  assert.equal(output.status, 302);

  const { rows: afterOutput } = await query(
    'SELECT quantity FROM ingredients WHERE id = $1',
    [ingredientId],
  );
  assert.equal(Number(afterOutput[0].quantity), 8.5);

  const insufficient = await admin.post('/admin/inventario/movimientos', {
    ingredientId: String(ingredientId),
    type: 'salida',
    quantity: '999',
    reason: '',
  });
  assert.equal(insufficient.status, 409);
  assert.match(await insufficient.text(), /Solo hay 8.5 kg/i);

  const adjust = await admin.post('/admin/inventario/movimientos', {
    ingredientId: String(ingredientId),
    type: 'ajuste',
    quantity: '1',
    reason: 'Ajuste de prueba',
  });
  assert.equal(adjust.status, 302);

  const inventory = await admin.get('/admin/inventario');
  assert.equal(inventory.status, 200);
  const inventoryHtml = await inventory.text();
  assert.ok(inventoryHtml.includes(INGREDIENT_NAME));
  assert.ok(inventoryHtml.includes('Bajo mínimo'));

  const { rows: movementRows } = await query(
    `SELECT movement_type, previous_quantity, resulting_quantity
       FROM inventory_movements
      WHERE ingredient_id = $1
      ORDER BY id ASC`,
    [ingredientId],
  );
  assert.equal(movementRows.length, 3);
  assert.equal(movementRows[2].movement_type, 'ajuste');
  assert.equal(Number(movementRows[2].previous_quantity), 8.5);
  assert.equal(Number(movementRows[2].resulting_quantity), 1);

  const invalid = await admin.post('/admin/inventario', {
    name: `QA Insumo inválido ${RUN_ID}`,
    unit: 'kg',
    quantity: '-1',
    minQuantity: '2',
  });
  assert.equal(invalid.status, 400);
  assert.match(await invalid.text(), /mayor o igual a cero/i);

  const deactivated = await admin.post(
    `/admin/inventario/${ingredientId}/estado`,
  );
  assert.equal(deactivated.status, 302);

  const inactiveMovement = await admin.post('/admin/inventario/movimientos', {
    ingredientId: String(ingredientId),
    type: 'entrada',
    quantity: '1',
    reason: '',
  });
  assert.equal(inactiveMovement.status, 409);
  assert.match(await inactiveMovement.text(), /está inactiva/i);
});

test('Desactivar un producto lo oculta sin borrar su historial', async () => {
  const disabled = await admin.post(`/admin/productos/${productId}/estado`);
  assert.equal(disabled.status, 302);

  const { rows } = await query(
    'SELECT is_active FROM products WHERE id = $1',
    [productId],
  );
  assert.equal(rows[0].is_active, false);

  const detail = await admin.get(`/producto/${productId}`);
  assert.equal(detail.status, 404);

  // Consume el mensaje flash del cambio de estado antes de revisar el catálogo.
  await admin.get('/catalogo');
  const catalog = await admin.get('/catalogo');
  assert.equal(catalog.status, 200);
  assert.ok(!(await catalog.text()).includes('Producto de prueba QA'));

  const listing = await admin.get('/admin/productos');
  assert.equal(listing.status, 200);
  assert.match(await listing.text(), /Inactivo/);
});
