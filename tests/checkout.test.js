'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

const DEMO_PASSWORD = 'panaderia_dev_only';
const SKUS = ['PD-001', 'PS-004'];
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const EMAIL_PREFIX = `checkout-qa-${RUN_ID}`;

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

function contactFor(overrides = {}) {
  return {
    nombre: 'María López',
    correo: `${EMAIL_PREFIX}@example.com`,
    telefono: '4181234567',
    entrega: 'domicilio',
    calle: 'Av. Hidalgo',
    numeroExterior: '123',
    numeroInterior: 'B',
    colonia: 'Centro',
    codigoPostal: '37800',
    referencias: 'Portón negro, entre Juárez e Hidalgo',
    ...overrides,
  };
}

function pickupContact(branch, overrides = {}) {
  const slot = branch.slots[branch.slots.length - 1];

  return contactFor({
    entrega: 'recogida',
    sucursal: String(branch.id),
    horario: slot.value,
    calle: '',
    numeroExterior: '',
    numeroInterior: '',
    colonia: '',
    codigoPostal: '',
    referencias: '',
    ...overrides,
  });
}

function paymentBody(submissionId, overrides = {}) {
  return {
    metodo: 'transferencia',
    referencia: '',
    terminos: 'on',
    submissionId,
    ...overrides,
  };
}

function submissionIdFrom(html) {
  const match = /name="submissionId" value="([^"]+)"/.exec(html);
  assert.ok(match, 'La pantalla de pago debe incluir el identificador de envío.');
  return match[1];
}

function pickupBranchesFrom(html) {
  const match =
    /<script type="application\/json" id="pickup-branches">([\s\S]*?)<\/script>/.exec(
      html,
    );
  assert.ok(match, 'La pantalla de contacto debe incluir las sucursales.');
  return JSON.parse(match[1]);
}

function confirmationFrom(location) {
  assert.ok(location, 'El checkout debe redirigir a la confirmación.');
  const url = new URL(location, 'http://localhost');
  const match = /^\/checkout\/confirmacion\/(.+)$/.exec(url.pathname);
  assert.ok(match, `Destino de confirmación inesperado: ${location}`);
  return {
    folio: decodeURIComponent(match[1]),
    token: url.searchParams.get('token') || '',
  };
}

async function addToCart(client, sku, quantity = 1) {
  const response = await client.post('/carrito/items', {
    productId: String(productIds[sku]),
    quantity: String(quantity),
    returnTo: '/carrito',
  });
  assert.equal(response.status, 302);
  return response;
}

async function saveContact(client, data) {
  return client.post('/checkout/contacto', data);
}

async function openPayment(client) {
  const response = await client.get('/checkout/pago');
  assert.equal(response.status, 200);
  const html = await response.text();
  return { response, html, submissionId: submissionIdFrom(html) };
}

async function orderCount(email) {
  const { rows } = await query(
    'SELECT count(*)::int AS count FROM orders WHERE customer_email = $1',
    [email],
  );
  return rows[0].count;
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
  await query(
    'DELETE FROM orders WHERE customer_email LIKE $1',
    [`checkout-qa-%@example.com`],
  );
  await query('UPDATE products SET stock = 20 WHERE sku = ANY($1::text[])', [
    SKUS,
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

test('El checkout exige un carrito con productos y no crea pedidos vacíos', async () => {
  const client = new HttpClient();

  const access = await client.get('/checkout/acceso');
  assert.equal(access.status, 302);
  assert.equal(access.headers.get('location'), '/carrito');

  const payment = await client.get('/checkout/pago');
  assert.equal(payment.status, 302);
  assert.equal(payment.headers.get('location'), '/carrito');

  const cart = await client.get('/carrito');
  const cartHtml = await cart.text();
  assert.ok(cartHtml.includes('Tu carrito está vacío'));
  assert.ok(cartHtml.includes('Agrega productos disponibles desde el catálogo'));

  const contact = await client.get('/checkout/contacto');
  assert.equal(contact.status, 302);
  assert.equal(contact.headers.get('location'), '/carrito');
});

test('La consulta de pedidos de invitado pide folio y token y se oculta del inicio con sesión', async () => {
  const anonymous = new HttpClient();
  const home = await anonymous.get('/');
  const homeHtml = await home.text();
  assert.ok(homeHtml.includes('href="/consultar-pedido"'));
  assert.ok(homeHtml.includes('¿Ya hiciste un pedido?'));

  const lookup = await anonymous.get('/consultar-pedido');
  assert.equal(lookup.status, 200);
  const lookupHtml = await lookup.text();
  assert.ok(lookupHtml.includes('name="folio"'));
  assert.ok(lookupHtml.includes('name="token"'));
  assert.ok(lookupHtml.includes('action="/consultar-pedido"'));

  const authenticated = new HttpClient();
  const login = await authenticated.post('/iniciar-sesion', {
    email: 'cliente@panaderia.local',
    password: DEMO_PASSWORD,
  });
  assert.equal(login.status, 302);

  const authenticatedHome = await authenticated.get('/');
  assert.ok(!(await authenticatedHome.text()).includes('href="/consultar-pedido"'));
});

test('El formulario de contacto muestra los errores de datos obligatorios', async () => {
  const client = new HttpClient();
  await addToCart(client, 'PD-001', 1);

  const response = await saveContact(
    client,
    contactFor({
      nombre: 'A',
      correo: 'no-es-correo',
      telefono: '123',
      calle: '',
      numeroExterior: '',
      colonia: '',
      codigoPostal: '12',
    }),
  );

  assert.equal(response.status, 400);
  const html = await response.text();
  assert.ok(html.includes('El nombre debe tener entre 3 y 120 caracteres.'));
  assert.ok(html.includes('Ingresa un correo electrónico válido.'));
  assert.ok(html.includes('El teléfono debe tener entre 10 y 15 dígitos.'));
  assert.ok(html.includes('La calle es obligatoria para envío a domicilio.'));
  assert.ok(
    html.includes('El número exterior es obligatorio para envío a domicilio.'),
  );
  assert.ok(html.includes('La colonia es obligatoria para envío a domicilio.'));
  assert.ok(html.includes('El código postal debe tener 5 dígitos.'));

  const missing = await saveContact(client, {});
  assert.equal(missing.status, 400);
  const missingHtml = await missing.text();
  assert.ok(
    missingHtml.includes('Escribe el nombre de quien recibe el pedido.'),
  );
  assert.ok(
    missingHtml.includes('Selecciona cómo quieres recibir tu pedido.'),
  );
});

test('La recogida valida que la sucursal exista y el horario sea válido', async () => {
  const client = new HttpClient();
  await addToCart(client, 'PD-001', 1);

  const contactScreen = await client.get('/checkout/contacto');
  const branches = pickupBranchesFrom(await contactScreen.text());
  assert.ok(branches.length > 0);
  const branch = branches[0];

  const badBranch = await saveContact(
    client,
    pickupContact(branch, { sucursal: '999999' }),
  );
  assert.equal(badBranch.status, 409);
  assert.ok(
    (await badBranch.text()).includes('La sucursal seleccionada no está disponible.'),
  );

  const badSlot = await saveContact(
    client,
    pickupContact(branch, { horario: 'mañana' }),
  );
  assert.equal(badSlot.status, 400);
  assert.ok(
    (await badSlot.text()).includes('Selecciona un horario de recogida válido.'),
  );

  const unavailableSlot = await saveContact(
    client,
    pickupContact(branch, { horario: '2020-01-01T10:00' }),
  );
  assert.equal(unavailableSlot.status, 409);
  assert.ok(
    (await unavailableSlot.text()).includes(
      'El horario de recogida seleccionado ya no está disponible.',
    ),
  );
});

test('Un invitado paga por transferencia y recibe folio, ticket y un pedido único', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-transfer@example.com`;

  await addToCart(client, 'PD-001', 2);

  const access = await client.get('/checkout/acceso');
  assert.equal(access.status, 200);
  assert.ok((await access.text()).includes('Comprar como invitado'));

  const guest = await client.post('/checkout/acceso/invitado');
  assert.equal(guest.status, 302);
  assert.equal(guest.headers.get('location'), '/checkout/contacto');

  const contact = await saveContact(
    client,
    contactFor({ correo: email, referencias: 'Casa de dos pisos' }),
  );
  assert.equal(contact.status, 302);
  assert.equal(contact.headers.get('location'), '/checkout/pago');

  const payment = await openPayment(client);
  assert.ok(payment.html.includes('Transferencia / depósito'));
  assert.ok(!payment.html.includes('value="terminal"'));
  assert.ok(payment.html.includes('$15.00'));
  assert.ok(payment.html.includes('$30.00'));
  assert.ok(payment.html.includes('No transfieras dinero real'));

  const created = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId, {
      referencia: 'REF-123',
    }),
  );
  assert.equal(created.status, 302);
  const confirmation = confirmationFrom(created.headers.get('location'));
  assert.match(confirmation.folio, /^DD-\d{8}-\d{4}$/);
  assert.match(confirmation.token, /^[a-f0-9]{64}$/);

  const confirmationPage = await client.get(
    `/checkout/confirmacion/${encodeURIComponent(confirmation.folio)}?token=${encodeURIComponent(confirmation.token)}`,
  );
  assert.equal(confirmationPage.status, 200);
  const confirmationHtml = await confirmationPage.text();
  assert.ok(confirmationHtml.includes(confirmation.folio));
  assert.ok(confirmationHtml.includes('Recibido'));
  assert.ok(confirmationHtml.includes('Pendiente de validación'));
  assert.ok(confirmationHtml.includes('Concha de vainilla'));
  assert.ok(confirmationHtml.includes('$15.00'));
  assert.ok(confirmationHtml.includes('Envío a domicilio'));

  const lookupClient = new HttpClient();
  const lookup = await lookupClient.post('/consultar-pedido', {
    folio: confirmation.folio,
    token: confirmation.token,
  });
  assert.equal(lookup.status, 200);
  const lookupHtml = await lookup.text();
  assert.ok(lookupHtml.includes(confirmation.folio));
  assert.ok(lookupHtml.includes('Estado del pedido'));
  assert.ok(lookupHtml.includes('Token de consulta para invitado'));

  const invalidLookup = await lookupClient.post('/consultar-pedido', {
    folio: confirmation.folio,
    token: '0'.repeat(64),
  });
  assert.equal(invalidLookup.status, 302);
  assert.equal(invalidLookup.headers.get('location'), '/consultar-pedido');
  const lookupError = await lookupClient.get('/consultar-pedido');
  assert.ok(
    (await lookupError.text()).includes(
      'No encontramos un pedido con esos datos.',
    ),
  );

  const stored = await query(
    `SELECT o.*, p.method, p.status AS payment_status, p.amount,
            p.transfer_reference
       FROM orders o
       JOIN payments p ON p.order_id = o.id
      WHERE o.folio = $1`,
    [confirmation.folio],
  );
  assert.equal(stored.rowCount, 1);
  const order = stored.rows[0];
  assert.equal(order.status, 'recibido');
  assert.equal(order.payment_status, 'pending');
  assert.equal(order.method, 'transferencia');
  assert.equal(Number(order.subtotal), 30);
  assert.equal(Number(order.discount_total), 15);
  assert.equal(Number(order.total), 15);
  assert.equal(Number(order.amount), 15);
  assert.equal(order.transfer_reference, 'REF-123');
  assert.equal(order.user_id, null);
  assert.equal(order.delivery_type, 'domicilio');
  assert.equal(order.address_line, 'Av. Hidalgo');
  assert.equal(order.address_number, '123');
  assert.equal(order.address_interior, 'B');
  assert.equal(order.neighborhood, 'Centro');
  assert.equal(order.postal_code, '37800');
  assert.equal(order.branch_id, null);
  assert.equal(order.pickup_at, null);

  const items = await query(
    `SELECT product_id, product_name, unit_price, unit_discount_percent,
            quantity, line_total
       FROM order_items
      WHERE order_id = $1`,
    [order.id],
  );
  assert.equal(items.rowCount, 1);
  assert.equal(Number(items.rows[0].product_id), productIds['PD-001']);
  assert.equal(items.rows[0].product_name, 'Concha de vainilla');
  assert.equal(Number(items.rows[0].unit_price), 7.5);
  assert.equal(Number(items.rows[0].unit_discount_percent), 50);
  assert.equal(Number(items.rows[0].quantity), 2);
  assert.equal(Number(items.rows[0].line_total), 15);

  const history = await query(
    `SELECT previous_status, new_status, note
       FROM order_status_history
      WHERE order_id = $1
      ORDER BY id ASC`,
    [order.id],
  );
  assert.equal(history.rowCount, 1);
  assert.equal(history.rows[0].previous_status, null);
  assert.equal(history.rows[0].new_status, 'recibido');

  // El ticket requiere el token del invitado; otro navegador no puede verlo.
  const stranger = new HttpClient();
  const anonymousTicket = await stranger.get(
    `/ticket/${encodeURIComponent(confirmation.folio)}`,
  );
  assert.equal(anonymousTicket.status, 404);

  const wrongToken = await stranger.get(
    `/ticket/${encodeURIComponent(confirmation.folio)}?token=${'0'.repeat(64)}`,
  );
  assert.equal(wrongToken.status, 404);

  const ticket = await stranger.get(
    `/ticket/${encodeURIComponent(confirmation.folio)}?token=${encodeURIComponent(confirmation.token)}`,
  );
  assert.equal(ticket.status, 200);
  const ticketHtml = await ticket.text();
  assert.ok(ticketHtml.includes(confirmation.folio));
  assert.ok(ticketHtml.includes('Concha de vainilla'));
  assert.ok(ticketHtml.includes('Pendiente de validación'));
  assert.ok(ticketHtml.includes('$15.00'));
  assert.ok(ticketHtml.includes('Imprimir ticket'));
  assert.ok(ticketHtml.includes('<script src="/js/ticket.js" defer></script>'));
  assert.ok(ticketHtml.includes('data-print-ticket'));
  assert.ok(!ticketHtml.includes('onclick='));

  const printScript = await stranger.get('/js/ticket.js');
  assert.equal(printScript.status, 200);
  assert.ok((await printScript.text()).includes('window.print()'));

  // Reenviar el mismo formulario no duplica el pedido.
  const duplicate = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId, { referencia: 'REF-123' }),
  );
  assert.equal(duplicate.status, 302);
  assert.equal(
    confirmationFrom(duplicate.headers.get('location')).folio,
    confirmation.folio,
  );
  assert.equal(await orderCount(email), 1);

  const emptyCart = await client.get('/carrito');
  assert.ok((await emptyCart.text()).includes('Tu carrito está vacío'));
});

test('La terminal solo se ofrece y acepta para recogida en sucursal', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-terminal@example.com`;

  await addToCart(client, 'PS-004', 1);

  const contactScreen = await client.get('/checkout/contacto');
  const branches = pickupBranchesFrom(await contactScreen.text());
  const branch = branches[0];

  const saved = await saveContact(client, pickupContact(branch, { correo: email }));
  assert.equal(saved.status, 302);

  const payment = await openPayment(client);
  assert.ok(payment.html.includes('value="terminal"'));
  assert.ok(payment.html.includes('Recogida en sucursal'));

  const created = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId, {
      metodo: 'terminal',
      referencia: 'NO-DEBE-GUARDARSE',
    }),
  );
  assert.equal(created.status, 302);
  const confirmation = confirmationFrom(created.headers.get('location'));

  const stored = await query(
    `SELECT o.delivery_type, o.address_line, o.branch_id, o.pickup_at,
            p.method, p.status, p.transfer_reference
       FROM orders o
       JOIN payments p ON p.order_id = o.id
      WHERE o.folio = $1`,
    [confirmation.folio],
  );
  assert.equal(stored.rowCount, 1);
  assert.equal(stored.rows[0].delivery_type, 'recogida');
  assert.equal(stored.rows[0].address_line, null);
  assert.ok(stored.rows[0].branch_id);
  assert.ok(stored.rows[0].pickup_at);
  assert.equal(stored.rows[0].method, 'terminal');
  assert.equal(stored.rows[0].status, 'pending');
  assert.equal(stored.rows[0].transfer_reference, null);

  const confirmationPage = await client.get(
    `/checkout/confirmacion/${encodeURIComponent(confirmation.folio)}?token=${encodeURIComponent(confirmation.token)}`,
  );
  const confirmationHtml = await confirmationPage.text();
  assert.ok(confirmationHtml.includes('Recogida en sucursal'));
  assert.ok(confirmationHtml.includes(branch.name));
  assert.ok(confirmationHtml.includes('terminal física al recoger'));
  assert.ok(confirmationHtml.includes('Pendiente de validación'));
});

test('La terminal se rechaza en pedidos a domicilio sin crear el pedido', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-domicilio-terminal@example.com`;

  await addToCart(client, 'PD-001', 1);
  const saved = await saveContact(client, contactFor({ correo: email }));
  assert.equal(saved.status, 302);

  const payment = await openPayment(client);
  const rejected = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId, { metodo: 'terminal' }),
  );

  assert.equal(rejected.status, 409);
  const html = await rejected.text();
  assert.ok(
    html.includes(
      'El pago con terminal física solo está disponible para pedidos de recogida en sucursal.',
    ),
  );
  assert.equal(await orderCount(email), 0);
});

test('Si el stock cambió, el backend rechaza el pedido y lo informa en el carrito', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-stock@example.com`;

  await addToCart(client, 'PD-001', 5);
  const saved = await saveContact(client, contactFor({ correo: email }));
  assert.equal(saved.status, 302);

  const payment = await openPayment(client);

  try {
    await setStock('PD-001', 3);

    const rejected = await client.post(
      '/checkout/pago',
      paymentBody(payment.submissionId),
    );
    assert.equal(rejected.status, 302);
    assert.equal(rejected.headers.get('location'), '/carrito');

    const cart = await client.get('/carrito');
    const cartHtml = await cart.text();
    assert.ok(
      cartHtml.includes(
        'Solo hay 3 unidades disponibles de “Concha de vainilla”. Ajusta la cantidad en tu carrito.',
      ),
    );
    assert.ok(cartHtml.includes('value="3"'));
    assert.equal(await orderCount(email), 0);

    await setStock('PD-001', 0);
    const outOfStock = await client.post(
      '/checkout/pago',
      paymentBody(payment.submissionId),
    );
    assert.equal(outOfStock.status, 302);
    assert.equal(outOfStock.headers.get('location'), '/carrito');

    const outHtml = await (await client.get('/carrito')).text();
    assert.ok(
      outHtml.includes(
        '“Concha de vainilla” está agotado. Quítalo del carrito para continuar.',
      ),
    );
    assert.ok(outHtml.includes('Hay productos agotados en tu carrito.'));
    assert.equal(await orderCount(email), 0);
  } finally {
    await setStock('PD-001', 20);
  }
});

test('Un cliente registrado conserva su pedido y puede abrir el ticket sin token', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-client@example.com`;

  const login = await client.post('/iniciar-sesion', {
    email: 'cliente@panaderia.local',
    password: DEMO_PASSWORD,
  });
  assert.equal(login.status, 302);

  await addToCart(client, 'PD-001', 1);

  const access = await client.get('/checkout/acceso');
  assert.equal(access.status, 302);
  assert.equal(access.headers.get('location'), '/checkout/contacto');

  const saved = await saveContact(client, contactFor({ correo: email }));
  assert.equal(saved.status, 302);

  const payment = await openPayment(client);
  const created = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId),
  );
  assert.equal(created.status, 302);
  const confirmation = confirmationFrom(created.headers.get('location'));

  const stored = await query(
    `SELECT o.user_id, o.customer_email, p.status
       FROM orders o
       JOIN payments p ON p.order_id = o.id
      WHERE o.folio = $1`,
    [confirmation.folio],
  );
  assert.equal(stored.rowCount, 1);
  assert.ok(stored.rows[0].user_id);
  assert.equal(stored.rows[0].customer_email, email);
  assert.equal(stored.rows[0].status, 'pending');

  const profile = await client.get('/mi-perfil');
  assert.equal(profile.status, 200);
  const profileHtml = await profile.text();
  assert.ok(profileHtml.includes(confirmation.folio));
  assert.ok(profileHtml.includes('Recibido'));
  assert.ok(profileHtml.includes('Ver detalle'));
  assert.ok(!profileHtml.includes('Aún no hay pedidos asociados'));

  const ticket = await client.get(
    `/ticket/${encodeURIComponent(confirmation.folio)}`,
  );
  assert.equal(ticket.status, 200);
  assert.ok((await ticket.text()).includes(confirmation.folio));

  // Un invitado sin token no puede ver el pedido de otra persona.
  const stranger = new HttpClient();
  const forbidden = await stranger.get(
    `/ticket/${encodeURIComponent(confirmation.folio)}`,
  );
  assert.equal(forbidden.status, 404);
});

test('Un administrador solo puede comprar como invitado y el pedido queda sin cuenta asociada', async () => {
  const client = new HttpClient();
  const email = `${EMAIL_PREFIX}-admin-guest@example.com`;

  const login = await client.post('/iniciar-sesion', {
    email: 'admin@panaderia.local',
    password: DEMO_PASSWORD,
  });
  assert.equal(login.status, 302);

  await addToCart(client, 'PD-001', 1);

  const cart = await client.get('/carrito');
  const cartHtml = await cart.text();
  assert.ok(cartHtml.includes('No puedes comprar como administrador.'));
  assert.ok(cartHtml.includes('Continuar como invitado'));
  assert.ok(cartHtml.includes('action="/checkout/acceso/invitado"'));

  const blocked = await client.get('/checkout/contacto');
  assert.equal(blocked.status, 302);
  assert.equal(blocked.headers.get('location'), '/carrito');

  const blockedPayment = await client.get('/checkout/pago');
  assert.equal(blockedPayment.status, 302);
  assert.equal(blockedPayment.headers.get('location'), '/carrito');

  const guest = await client.post('/checkout/acceso/invitado');
  assert.equal(guest.status, 302);
  assert.equal(guest.headers.get('location'), '/checkout/contacto');

  const contactPage = await client.get('/checkout/contacto');
  assert.equal(contactPage.status, 200);
  const contactHtml = await contactPage.text();
  assert.match(contactHtml, /id="nombre"[^>]*value=""/);
  assert.match(contactHtml, /id="correo"[^>]*value=""/);
  assert.match(contactHtml, /id="telefono"[^>]*value=""/);

  const saved = await saveContact(client, contactFor({ correo: email }));
  assert.equal(saved.status, 302);

  const payment = await openPayment(client);
  const created = await client.post(
    '/checkout/pago',
    paymentBody(payment.submissionId),
  );
  assert.equal(created.status, 302);
  const confirmation = confirmationFrom(created.headers.get('location'));
  assert.ok(confirmation.token);

  const stored = await query(
    `SELECT o.user_id, o.customer_email
       FROM orders o
      WHERE o.folio = $1`,
    [confirmation.folio],
  );
  assert.equal(stored.rowCount, 1);
  assert.equal(stored.rows[0].user_id, null);
  assert.equal(stored.rows[0].customer_email, email);
});
