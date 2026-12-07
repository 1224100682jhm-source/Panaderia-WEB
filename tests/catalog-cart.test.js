'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');
const PricingService = require('../src/services/PricingService');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const SKUS = ['PD-001', 'PS-004', 'PA-012', 'PD-020', 'PD-005'];

let server;
let base;
let productIds = {};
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
        const sid = sessionIdFromCookie(value);
        if (sid) {
          sessionIds.add(sid);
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

function sessionIdFromCookie(value) {
  const decoded = decodeURIComponent(value);
  if (!decoded.startsWith('s:')) {
    return null;
  }
  return decoded.slice(2).split('.')[0];
}

async function setStock(sku, stock) {
  await query('UPDATE products SET stock = $2 WHERE sku = $1', [sku, stock]);
}

// La sesión se escribe en PostgreSQL de forma asíncrona al terminar la
// respuesta; se espera unos instantes a que exista antes de leerla.
async function waitForSession(sid, { timeout = 2000 } = {}) {
  const deadline = Date.now() + timeout;

  for (;;) {
    const stored = await query('SELECT sess FROM session WHERE sid = $1', [sid]);

    if (stored.rowCount > 0) {
      return stored;
    }

    if (Date.now() >= deadline) {
      return stored;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;

  const { rows } = await query(
    'SELECT id, sku FROM products WHERE sku = ANY($1::text[])',
    [SKUS],
  );
  productIds = Object.fromEntries(rows.map((row) => [row.sku, Number(row.id)]));
});

test.after(async () => {
  // Deja el catálogo demo como lo define el seed.
  await query('UPDATE products SET stock = 20 WHERE sku = ANY($1::text[])', [SKUS]);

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

test('El catálogo público muestra productos, precios y disponibilidad desde PostgreSQL', async () => {
  const client = new HttpClient();
  const response = await client.get('/catalogo');

  assert.equal(response.status, 200);
  const html = await response.text();

  assert.ok(html.includes('Catálogo completo'));
  for (const name of [
    'Concha de vainilla',
    'Baguette tradicional',
    'Pastel de tres leches',
    'Pan de muerto',
    'Croissant de mantequilla',
  ]) {
    assert.ok(html.includes(name), `El catálogo debe mostrar ${name}.`);
  }

  assert.ok(html.includes('Pan dulce'));
  assert.ok(html.includes('DISPONIBLE'));
  // Concha: 15.00 con la promoción vigente de 50 %.
  assert.ok(html.includes('$7.50'));
  assert.ok(html.includes('50%'));
  assert.ok(!html.includes('AGOTADO'));

  const filtered = await client.get('/catalogo?categoria=Pan%20dulce');
  assert.equal(filtered.status, 200);
  const filteredHtml = await filtered.text();
  assert.ok(filteredHtml.includes('Concha de vainilla'));
  assert.ok(filteredHtml.includes('Pan de muerto'));
  assert.ok(!filteredHtml.includes('Baguette tradicional'));

  const detail = await client.get(`/producto/${productIds['PD-001']}`);
  assert.equal(detail.status, 200);
  const detailHtml = await detail.text();
  assert.ok(detailHtml.includes('Concha de vainilla'));
  assert.ok(detailHtml.includes('$7.50'));
  assert.ok(detailHtml.includes('$15.00'));
  assert.ok(detailHtml.includes('20 unidades disponibles'));
  assert.ok(detailHtml.includes('Mitad de precio en concha'));

  const notFound = await client.get('/producto/999999');
  assert.equal(notFound.status, 404);
});

test('Las categorías y promociones públicas se alimentan de la base de datos', async () => {
  const client = new HttpClient();

  const categories = await client.get('/categorias');
  assert.equal(categories.status, 200);
  const categoriesHtml = await categories.text();
  for (const name of ['Pan dulce', 'Pan salado', 'Pasteles', 'Bebidas']) {
    assert.ok(categoriesHtml.includes(name));
  }
  assert.ok(categoriesHtml.includes('con existencia'));

  const filtered = await client.get('/categorias?categoria=Pan%20dulce');
  assert.equal(filtered.status, 200);
  const filteredHtml = await filtered.text();
  assert.ok(filteredHtml.includes('Concha de vainilla'));
  assert.ok(!filteredHtml.includes('Baguette tradicional'));

  const promotions = await client.get('/promociones');
  assert.equal(promotions.status, 200);
  const promotionsHtml = await promotions.text();
  assert.ok(promotionsHtml.includes('Mitad de precio en concha'));
  assert.ok(promotionsHtml.includes('50%'));
  assert.ok(promotionsHtml.includes('Descuento porcentual ficticio'));
  assert.ok(promotionsHtml.includes('Ver producto'));
  assert.ok(!promotionsHtml.includes('2x1'));
  assert.ok(!promotionsHtml.includes('Lleva dos conchas'));
});

test('El carrito vacío se muestra sin líneas y con total en cero', async () => {
  const client = new HttpClient();
  const response = await client.get('/carrito');

  assert.equal(response.status, 200);
  const html = await response.text();
  assert.ok(html.includes('Tu carrito está vacío'));
  assert.ok(html.includes('0 unidades en el carrito'));
  assert.ok(html.includes('>0</span>'));
});

test('Agregar, cambiar cantidad y quitar productos actualiza el carrito y los totales', async () => {
  const client = new HttpClient();
  const addResponse = await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '2',
    returnTo: '/catalogo',
  });

  assert.equal(addResponse.status, 302);
  assert.equal(addResponse.headers.get('location'), '/catalogo');

  const cart = await client.get('/carrito');
  assert.equal(cart.status, 200);
  let html = await cart.text();
  assert.ok(html.includes('Concha de vainilla'));
  assert.ok(html.includes('2 unidades en el carrito.'));
  assert.ok(html.includes('$30.00')); // Subtotal con precio base.
  assert.ok(html.includes('$15.00')); // Total y descuento de 50 %.
  assert.ok(html.includes('value="2"'));

  const catalog = await client.get('/catalogo');
  assert.ok((await catalog.text()).includes('En tu carrito: 2 unidades'));

  const updateResponse = await client.post(
    `/carrito/items/${productIds['PD-001']}`,
    { quantity: '3' },
  );
  assert.equal(updateResponse.status, 302);
  assert.equal(updateResponse.headers.get('location'), '/carrito');

  const updated = await client.get('/carrito');
  html = await updated.text();
  assert.ok(html.includes('3 unidades en el carrito.'));
  assert.ok(html.includes('$45.00'));
  assert.ok(html.includes('$22.50'));
  assert.ok(html.includes('value="3"'));

  const removeResponse = await client.post(
    `/carrito/items/${productIds['PD-001']}/eliminar`,
    {},
  );
  assert.equal(removeResponse.status, 302);

  const empty = await client.get('/carrito');
  assert.ok((await empty.text()).includes('Tu carrito está vacío'));
});

test('El carrito rechaza cantidades inválidas, productos inexistentes y excesos de stock', async () => {
  const client = new HttpClient();

  const tooMany = await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '21',
    returnTo: '/carrito',
  });
  assert.equal(tooMany.status, 302);

  let html = await (await client.get('/carrito')).text();
  assert.ok(html.includes('Solo hay 20 unidades disponibles de “Concha de vainilla”.'));
  assert.ok(html.includes('Tu carrito está vacío'));

  const zero = await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '0',
    returnTo: '/carrito',
  });
  assert.equal(zero.status, 302);
  html = await (await client.get('/carrito')).text();
  assert.ok(
    html.includes('La cantidad debe ser un número entero entre 1 y 9999.'),
  );

  const decimal = await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '1.5',
    returnTo: '/carrito',
  });
  assert.equal(decimal.status, 302);
  html = await (await client.get('/carrito')).text();
  assert.ok(
    html.includes('La cantidad debe ser un número entero entre 1 y 9999.'),
  );

  const unknown = await client.post('/carrito/items', {
    productId: '999999',
    quantity: '1',
    returnTo: '/carrito',
  });
  assert.equal(unknown.status, 302);
  html = await (await client.get('/carrito')).text();
  assert.ok(html.includes('El producto no existe o ya no está disponible.'));

  const missing = await client.post('/carrito/items', {
    quantity: '1',
    returnTo: '/carrito',
  });
  assert.equal(missing.status, 302);
  html = await (await client.get('/carrito')).text();
  assert.ok(html.includes('Selecciona un producto.'));

  const updateMissing = await client.post(
    `/carrito/items/${productIds['PD-001']}`,
    { quantity: '2' },
  );
  assert.equal(updateMissing.status, 302);
  html = await (await client.get('/carrito')).text();
  assert.ok(html.includes('Ese producto no está en tu carrito.'));
});

test('El carrito vuelve a comprobar el stock y ajusta o marca productos agotados', async () => {
  const client = new HttpClient();

  await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '5',
    returnTo: '/carrito',
  });

  try {
    await setStock('PD-001', 3);

    let html = await (await client.get('/carrito')).text();
    assert.ok(html.includes('Solo hay 3 unidades de “Concha de vainilla”'));
    assert.ok(html.includes('value="3"'));
    assert.ok(html.includes('$22.50'));

    await setStock('PD-001', 0);

    html = await (await client.get('/carrito')).text();
    assert.ok(html.includes('Agotado: no se puede comprar en este momento.'));
    assert.ok(html.includes('No disponible'));
    assert.ok(html.includes('Hay productos agotados en tu carrito.'));
    assert.ok(html.includes('$0.00'));

    const addOutOfStock = await client.post('/carrito/items', {
      productId: String(productIds['PD-001']),
      quantity: '1',
      returnTo: '/carrito',
    });
    assert.equal(addOutOfStock.status, 302);

    html = await (await client.get('/carrito')).text();
    assert.ok(html.includes('“Concha de vainilla” está agotado'));
  } finally {
    await setStock('PD-001', 20);
  }

  await client.post(`/carrito/items/${productIds['PD-001']}/eliminar`, {});
});

test('Los productos agotados se muestran como agotados y no se pueden agregar', async () => {
  const client = new HttpClient();

  try {
    await setStock('PS-004', 0);

    const catalog = await client.get('/catalogo');
    const catalogHtml = await catalog.text();
    assert.ok(catalogHtml.includes('AGOTADO'));
    assert.ok(catalogHtml.includes('Sin stock disponible'));

    const detail = await client.get(`/producto/${productIds['PS-004']}`);
    const detailHtml = await detail.text();
    assert.ok(detailHtml.includes('Agotado'));
    assert.ok(detailHtml.includes('no se puede agregar ni comprar'));

    const addResponse = await client.post('/carrito/items', {
      productId: String(productIds['PS-004']),
      quantity: '1',
      returnTo: '/catalogo',
    });
    assert.equal(addResponse.status, 302);

    const cartHtml = await (await client.get('/carrito')).text();
    assert.ok(cartHtml.includes('está agotado y no se puede agregar al carrito'));
    assert.ok(cartHtml.includes('Tu carrito está vacío'));

    // Sin existencias, la promoción de la concha deja de mostrarse.
    await setStock('PD-001', 0);
    const promotionsHtml = await (await client.get('/promociones')).text();
    assert.ok(promotionsHtml.includes('no hay promociones vigentes'));
  } finally {
    await setStock('PS-004', 20);
    await setStock('PD-001', 20);
  }
});

test('El carrito queda guardado en la sesión PostgreSQL por 7 días', async () => {
  const client = new HttpClient();
  const response = await client.post('/carrito/items', {
    productId: String(productIds['PD-005']),
    quantity: '1',
    returnTo: '/carrito',
  });

  assert.equal(response.status, 302);

  const setCookie = response.headers.get('set-cookie') || '';
  const expiresMatch = /Expires=([^;]+)/i.exec(setCookie);
  assert.ok(expiresMatch, 'La cookie del carrito debe incluir Expires.');
  const responseDate = new Date(response.headers.get('date') || Date.now());
  const ttl = new Date(expiresMatch[1]).getTime() - responseDate.getTime();
  assert.ok(
    Math.abs(ttl - SEVEN_DAYS_MS) <= 60 * 1000,
    `El carrito debe durar 7 días; recibido ${ttl} ms.`,
  );

  const cookie = client.cookies.get('panaderia.sid');
  assert.ok(cookie);
  const sid = sessionIdFromCookie(cookie);
  assert.ok(sid);

  const stored = await waitForSession(sid);
  assert.equal(stored.rowCount, 1, 'La sesión del carrito debe estar en PostgreSQL.');
  assert.deepEqual(stored.rows[0].sess.cart, [
    { productId: productIds['PD-005'], quantity: 1 },
  ]);
  assert.equal(stored.rows[0].sess.cookie.originalMaxAge, SEVEN_DAYS_MS);
});

test('Al iniciar sesión se conserva el carrito del invitado', async () => {
  const client = new HttpClient();

  await client.post('/carrito/items', {
    productId: String(productIds['PD-001']),
    quantity: '2',
    returnTo: '/carrito',
  });

  const login = await client.post('/iniciar-sesion', {
    email: 'cliente@panaderia.local',
    password: 'panaderia_dev_only',
  });
  assert.equal(login.status, 302);

  const html = await (await client.get('/carrito')).text();
  assert.ok(html.includes('2 unidades en el carrito.'));
  assert.ok(html.includes('Concha de vainilla'));
  assert.ok(html.includes('$15.00'));

  await client.post(`/carrito/items/${productIds['PD-001']}/eliminar`, {});
});

test('Los productos desactivados se retiran del carrito al consultarlo', async () => {
  const client = new HttpClient();

  await client.post('/carrito/items', {
    productId: String(productIds['PS-004']),
    quantity: '2',
    returnTo: '/carrito',
  });

  try {
    await query('UPDATE products SET is_active = false WHERE id = $1', [
      productIds['PS-004'],
    ]);

    const html = await (await client.get('/carrito')).text();
    assert.ok(html.includes('ya no está disponible y se quitó del carrito'));
    assert.ok(html.includes('Tu carrito está vacío'));
  } finally {
    await query('UPDATE products SET is_active = true WHERE id = $1', [
      productIds['PS-004'],
    ]);
  }
});

test('El precio final usa solo el mayor descuento válido y redondea a dos decimales', () => {
  const baseProduct = {
    id: 1,
    sku: 'TEST-01',
    name: 'Producto de prueba',
    category_id: 1,
    category_name: 'Pruebas',
    base_price: '15.00',
    discount_percent: '10',
    promotion_discount_percent: '50',
    stock: '20',
    min_stock: '5',
    image_url: null,
    is_active: true,
    is_seasonal: false,
    promotion_name: 'Promoción de prueba',
  };

  const withPromotion = PricingService.priceProduct(baseProduct);
  assert.equal(withPromotion.discountPercent, 50);
  assert.equal(withPromotion.finalPrice, 7.5);
  assert.equal(withPromotion.discountAmount, 7.5);

  const ownHigher = PricingService.priceProduct({
    ...baseProduct,
    discount_percent: '100',
    promotion_discount_percent: '50',
  });
  assert.equal(ownHigher.discountPercent, 100);
  assert.equal(ownHigher.finalPrice, 0);

  const clamped = PricingService.priceProduct({
    ...baseProduct,
    discount_percent: '150',
    promotion_discount_percent: '0',
  });
  assert.equal(clamped.discountPercent, 100);
  assert.equal(clamped.finalPrice, 0);

  const rounded = PricingService.priceProduct({
    ...baseProduct,
    base_price: '0.10',
    discount_percent: '33.33',
    promotion_discount_percent: '0',
  });
  assert.equal(rounded.finalPrice, 0.07);

  const noDiscount = PricingService.priceProduct({
    ...baseProduct,
    base_price: '25.00',
    discount_percent: '0',
    promotion_discount_percent: '0',
  });
  assert.equal(noDiscount.finalPrice, 25);
  assert.equal(noDiscount.hasDiscount, false);
});

