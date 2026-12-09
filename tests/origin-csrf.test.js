'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

const DEMO_PASSWORD = 'panaderia_dev_only';
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const EMAIL_PREFIX = `origin-qa-${RUN_ID}`;
const SKU = 'PD-001';

let server;
let base;
let productId;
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
    const { origin = base, ...init } = options;
    const headers = new Headers(init.headers || {});

    if (origin !== null) {
      headers.set('Origin', origin);
    }

    const cookie = this.cookieHeader();
    if (cookie) {
      headers.set('Cookie', cookie);
    }

    const response = await fetch(`${base}${path}`, {
      redirect: 'manual',
      ...init,
      headers,
    });

    this.storeCookies(response);
    return response;
  }

  get(path, options = {}) {
    return this.request(path, options);
  }

  async csrfToken() {
    const loginPage = await this.get('/iniciar-sesion');
    const loginHtml = await loginPage.text();
    let match = /name="_csrf" value="([^"]+)"/.exec(loginHtml);

    if (!match) {
      const home = await this.get('/');
      match = /name="_csrf" value="([^"]+)"/.exec(await home.text());
    }

    assert.ok(match, 'La página debe incluir un token CSRF.');
    return match[1];
  }

  async post(path, data = {}, options = {}) {
    const { origin = base, csrf = 'auto', headers = {} } = options;
    const body = new URLSearchParams(data || {});
    let token = null;

    if (csrf === 'auto') {
      token = await this.csrfToken();
    } else if (typeof csrf === 'string') {
      token = csrf;
    }

    if (token) {
      body.set('_csrf', token);
    }

    return this.request(path, {
      method: 'POST',
      origin,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...headers,
      },
      body: body.toString(),
    });
  }
}

function registrationData(email, overrides = {}) {
  return {
    name: 'Cliente Origen QA',
    email,
    phone: '4181234567',
    password: 'cliente_dev_123',
    password_confirm: 'cliente_dev_123',
    ...overrides,
  };
}

async function cartHtml(client) {
  return (await client.get('/carrito')).text();
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;

  const { rows } = await query('SELECT id FROM products WHERE sku = $1', [SKU]);
  assert.equal(rows.length, 1, `Debe existir el producto ${SKU}.`);
  productId = Number(rows[0].id);
});

test.after(async () => {
  if (sessionIds.size > 0) {
    await query('DELETE FROM session WHERE sid = ANY($1::text[])', [
      [...sessionIds],
    ]);
  }

  await query(
    "DELETE FROM session WHERE sess->'user'->>'email' LIKE 'origin-qa-%@panaderia.local'",
  );
  await query(
    "DELETE FROM users WHERE email LIKE 'origin-qa-%@panaderia.local'",
  );

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await pool.end();
});

test('Un origen opaco con token CSRF permite iniciar sesión, crear cuenta y usar el carrito', async () => {
  const loginClient = new HttpClient();
  const loginToken = await loginClient.csrfToken();
  const login = await loginClient.post(
    '/iniciar-sesion',
    { email: 'cliente@panaderia.local', password: DEMO_PASSWORD },
    { origin: 'null', csrf: loginToken },
  );

  assert.equal(login.status, 302);
  assert.equal(login.headers.get('location'), '/');
  assert.match(await (await loginClient.get('/')).text(), /Cliente Demo/);

  const cartClient = new HttpClient();
  const cartToken = await cartClient.csrfToken();
  const add = await cartClient.post(
    '/carrito/items',
    {
      productId: String(productId),
      quantity: '1',
      returnTo: '/carrito',
    },
    { origin: 'null', csrf: cartToken },
  );

  assert.equal(add.status, 302);
  assert.match(await cartHtml(cartClient), /Concha de vainilla/);

  const email = `${EMAIL_PREFIX}-nuevo@panaderia.local`;
  const registerClient = new HttpClient();
  const registerToken = await registerClient.csrfToken();
  const register = await registerClient.post(
    '/crear-cuenta',
    registrationData(email),
    { origin: 'null', csrf: registerToken },
  );

  assert.equal(register.status, 302);
  assert.equal(register.headers.get('location'), '/mi-perfil');

  const stored = await query('SELECT id FROM users WHERE email = $1', [email]);
  assert.equal(stored.rowCount, 1);
});

test('Un origen válido con token CSRF permite modificar el carrito', async () => {
  const client = new HttpClient();
  const token = await client.csrfToken();
  const add = await client.post(
    '/carrito/items',
    {
      productId: String(productId),
      quantity: '2',
      returnTo: '/carrito',
    },
    { origin: base, csrf: token },
  );

  assert.equal(add.status, 302);
  assert.match(await cartHtml(client), /2 unidades en el carrito/);
});

test('Origin nulo sin token CSRF se rechaza sin modificar datos', async () => {
  const client = new HttpClient();
  await client.csrfToken(); // Crea una sesión con token, pero no lo enviamos.

  const add = await client.post(
    '/carrito/items',
    {
      productId: String(productId),
      quantity: '1',
      returnTo: '/carrito',
    },
    { origin: 'null', csrf: null },
  );
  assert.equal(add.status, 403);
  assert.match(await cartHtml(client), /Tu carrito está vacío/);

  const email = `${EMAIL_PREFIX}-sin-token@panaderia.local`;
  const register = await client.post(
    '/crear-cuenta',
    registrationData(email),
    { origin: 'null', csrf: null },
  );
  assert.equal(register.status, 403);

  const stored = await query('SELECT id FROM users WHERE email = $1', [email]);
  assert.equal(stored.rowCount, 0);

  const login = await client.post(
    '/iniciar-sesion',
    { email: 'cliente@panaderia.local', password: DEMO_PASSWORD },
    { origin: 'null', csrf: null },
  );
  assert.equal(login.status, 403);

  const homeHtml = await (await client.get('/')).text();
  assert.match(homeHtml, /Iniciar sesión/);
  assert.match(homeHtml, /Pan recién horneado todos los días/);
  assert.match(homeHtml, /¿Qué se te antoja hoy\?/);
  assert.doesNotMatch(homeHtml, /Cliente Demo/);
});

test('Un origen válido sin token CSRF se rechaza sin modificar datos', async () => {
  const client = new HttpClient();
  await client.csrfToken();

  const add = await client.post(
    '/carrito/items',
    {
      productId: String(productId),
      quantity: '1',
      returnTo: '/carrito',
    },
    { origin: base, csrf: null },
  );

  assert.equal(add.status, 403);
  assert.match(await cartHtml(client), /Tu carrito está vacío/);
});

test('Un origen externo se rechaza aunque incluya un token CSRF válido', async () => {
  const client = new HttpClient();
  const token = await client.csrfToken();
  const add = await client.post(
    '/carrito/items',
    {
      productId: String(productId),
      quantity: '1',
      returnTo: '/carrito',
    },
    { origin: 'https://evil.example', csrf: token },
  );

  assert.equal(add.status, 403);
  assert.match(await cartHtml(client), /Tu carrito está vacío/);
});

test('El token de otra sesión no se acepta con un origen opaco', async () => {
  const owner = new HttpClient();
  const foreignToken = await owner.csrfToken();

  const attacker = new HttpClient();
  await attacker.csrfToken();

  const email = `${EMAIL_PREFIX}-ajeno@panaderia.local`;
  const register = await attacker.post(
    '/crear-cuenta',
    registrationData(email),
    { origin: 'null', csrf: foreignToken },
  );

  assert.equal(register.status, 403);
  const stored = await query('SELECT id FROM users WHERE email = $1', [email]);
  assert.equal(stored.rowCount, 0);
});
