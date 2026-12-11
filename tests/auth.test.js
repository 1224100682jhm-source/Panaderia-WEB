'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const app = require('../src/app');
const { pool, query } = require('../src/config/db');

const DEMO_PASSWORD = 'panaderia_dev_only';
const TEST_PREFIX = 'qa-';
const RUN_ID = `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;

let server;
let base;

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
      } else {
        this.cookies.set(name, value);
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

async function loginAs(email, password = DEMO_PASSWORD, returnTo = null) {
  const client = new HttpClient();
  const payload = { email, password };
  if (returnTo) {
    payload.returnTo = returnTo;
  }

  const response = await client.post('/iniciar-sesion', payload);
  assert.equal(response.status, 302, `El acceso de ${email} debió redirigir.`);
  return { client, response };
}

test.before(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await query(
    "DELETE FROM session WHERE sess->'user'->>'email' LIKE 'qa-%@panaderia.local'",
  );
  await query("DELETE FROM users WHERE email LIKE 'qa-%@panaderia.local'");
  await pool.end();
});

test('Cada rol inicia sesión, conserva la sesión y solo entra donde puede', async () => {
  const accounts = [
    {
      email: 'admin@panaderia.local',
      name: 'Administrador Demo',
      role: 'Administrador',
      admin: true,
      profile: false,
    },
    {
      email: 'empleado@panaderia.local',
      name: 'Empleado Demo',
      role: 'Empleado',
      admin: false,
      profile: false,
    },
    {
      email: 'cocina@panaderia.local',
      name: 'Cocina Demo',
      role: 'Cocina',
      admin: false,
      profile: false,
    },
    {
      email: 'repartidor@panaderia.local',
      name: 'Repartidor Demo',
      role: 'Repartidor',
      admin: false,
      profile: false,
    },
    {
      email: 'cliente@panaderia.local',
      name: 'Cliente Demo',
      role: 'Cliente',
      admin: false,
      profile: true,
    },
  ];

  for (const account of accounts) {
    const { client, response } = await loginAs(account.email);
    assert.equal(
      response.headers.get('location'),
      account.admin ? '/admin' : '/',
    );

    const setCookie = response.headers.get('set-cookie') || '';
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    const expiresMatch = /Expires=([^;]+)/i.exec(setCookie);
    assert.ok(expiresMatch, 'La cookie de sesión debe incluir Expires.');
    const responseDate = new Date(response.headers.get('date') || Date.now());
    const expiresAt = new Date(expiresMatch[1]);
    const ttl = expiresAt.getTime() - responseDate.getTime();
    assert.ok(
      Math.abs(ttl - 8 * 60 * 60 * 1000) <= 60 * 1000,
      `La sesión autenticada debe durar 8 horas; recibido ${ttl} ms.`,
    );

    const home = await client.get('/');
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.ok(homeHtml.includes(account.name));
    if (account.profile) {
      assert.doesNotMatch(homeHtml, /Sesión iniciada\s*·\s*Cliente/);
      assert.doesNotMatch(homeHtml, /<span[^>]*>Cliente<\/span>/);
    } else {
      assert.ok(homeHtml.includes(account.role));
    }

    const adminPage = await client.get('/admin/personal');
    if (account.admin) {
      assert.equal(adminPage.status, 200);
      const adminHtml = await adminPage.text();
      assert.ok(adminHtml.includes('Gestión de Personal'));
      assert.ok(adminHtml.includes('Empleado Demo'));
      assert.ok(!adminHtml.includes('Cliente Demo'));
    } else {
      assert.equal(adminPage.status, 403);
      assert.match(await adminPage.text(), /Sin permiso/);
    }

    const profile = await client.get('/mi-perfil');
    if (account.profile) {
      assert.equal(profile.status, 200);
      const profileHtml = await profile.text();
      assert.ok(profileHtml.includes(account.name));
      assert.doesNotMatch(profileHtml, /<dt[^>]*>Rol<\/dt>/);
      assert.ok(profileHtml.includes('role="tablist"'));
      assert.ok(profileHtml.includes('aria-controls="datos-cuenta"'));
      assert.ok(profileHtml.includes('aria-controls="mis-pedidos"'));
      const tabsScript = await client.get('/js/profile-tabs.js');
      assert.equal(tabsScript.status, 200);
    } else {
      assert.equal(profile.status, 403);
    }
  }
});

test('El header público oculta Crear cuenta y agrupa la cuenta del cliente', async () => {
  const anonymous = new HttpClient();
  const headerFor = (html) => {
    const match = /<header class="site-header[^"]*"[\s\S]*?<\/header>/.exec(html);
    return match ? match[0] : '';
  };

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
    const header = headerFor(await response.text());

    assert.ok(header, `${path} debe incluir el header compartido.`);
    assert.ok(!header.includes('href="/crear-cuenta"'));
    assert.ok(header.includes('href="/iniciar-sesion"'));
    assert.ok(header.includes('data-nav-toggle'));
    assert.ok(header.includes('aria-controls="site-mobile-menu"'));
    assert.ok(!header.includes('data-user-menu-toggle'));
  }

  const { client } = await loginAs('cliente@panaderia.local');
  const clientHome = await client.get('/');
  const clientHomeHtml = await clientHome.text();
  const clientHeader = headerFor(clientHomeHtml);

  const navScript = await anonymous.get('/js/navigation.js');
  assert.equal(navScript.status, 200);
  assert.match(await navScript.text(), /data-nav-toggle/);

  assert.equal(
    (clientHeader.match(/data-user-menu-toggle/g) || []).length,
    1,
    'El cliente debe tener un único botón de perfil.',
  );
  assert.ok(clientHeader.includes('aria-controls="user-menu"'));
  assert.ok(clientHeader.includes('href="/mi-perfil"'));
  assert.ok(clientHeader.includes('href="/mi-perfil#mis-pedidos"'));
  assert.match(clientHomeHtml, /<a href="\/mi-perfil#mis-pedidos"[^>]*>Mis pedidos<\/a>/);
  assert.match(clientHeader, /Cerrar sesión/);
  assert.ok(!clientHeader.includes('href="/crear-cuenta"'));

  const profile = await client.get('/mi-perfil');
  assert.equal(profile.status, 200);
  const profileHtml = await profile.text();
  assert.ok(profileHtml.includes('id="datos-cuenta"'));
  assert.ok(profileHtml.includes('id="mis-pedidos"'));
});

test('El header no ofrece perfil de cliente al personal', async () => {
  for (const email of ['admin@panaderia.local', 'empleado@panaderia.local']) {
    const { client } = await loginAs(email);
    const response = await client.get('/');
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.ok(!html.includes('data-user-menu-toggle'));
    assert.ok(!html.includes('href="/mi-perfil"'));
    assert.ok(!html.includes('href="/crear-cuenta"'));
  }
});

test('Sin sesión, las rutas internas redirigen al acceso y respetan returnTo', async () => {
  const anonymous = new HttpClient();
  const protectedResponse = await anonymous.get('/admin/personal');

  assert.equal(protectedResponse.status, 302);
  assert.equal(
    protectedResponse.headers.get('location'),
    '/iniciar-sesion?returnTo=%2Fadmin%2Fpersonal',
  );

  const loginPage = await anonymous.get(
    '/iniciar-sesion?returnTo=%2Fadmin%2Fpersonal',
  );
  assert.equal(loginPage.status, 200);

  const loginResponse = await anonymous.post('/iniciar-sesion', {
    email: 'admin@panaderia.local',
    password: DEMO_PASSWORD,
    returnTo: '/admin/personal',
  });
  assert.equal(loginResponse.status, 302);
  assert.equal(loginResponse.headers.get('location'), '/admin/personal');

  const alreadyLoggedIn = await anonymous.get('/iniciar-sesion');
  assert.equal(alreadyLoggedIn.status, 302);
  assert.equal(alreadyLoggedIn.headers.get('location'), '/admin');

  const unsafeReturn = await anonymous.post('/iniciar-sesion', {
    email: 'admin@panaderia.local',
    password: DEMO_PASSWORD,
    returnTo: 'https://evil.example/robo',
  });
  assert.equal(unsafeReturn.status, 302);
  assert.equal(unsafeReturn.headers.get('location'), '/admin');
});

test('Credenciales incorrectas y cuentas inexistentes usan un solo mensaje', async () => {
  const client = new HttpClient();

  for (const email of [
    'admin@panaderia.local',
    `no-existe-${RUN_ID}@panaderia.local`,
  ]) {
    const response = await client.post('/iniciar-sesion', {
      email,
      password: 'contraseña_incorrecta',
    });

    assert.equal(response.status, 401);
    const html = await response.text();
    assert.ok(html.includes('Correo o contraseña incorrectos.'));
    assert.ok(!html.includes('contraseña_incorrecta'));
  }
});

test('El cierre de sesión elimina la sesión y vuelve al estado público', async () => {
  const { client } = await loginAs('empleado@panaderia.local');

  const before = await client.get('/');
  assert.ok((await before.text()).includes('Empleado Demo'));

  const logout = await client.post('/cerrar-sesion', {});
  assert.equal(logout.status, 302);
  assert.equal(logout.headers.get('location'), '/');
  assert.match(logout.headers.get('set-cookie') || '', /Expires=Thu, 01 Jan 1970/i);

  const after = await client.get('/');
  assert.equal(after.status, 200);
  const afterHtml = await after.text();
  assert.ok(afterHtml.includes('Iniciar sesión'));
  assert.ok(!afterHtml.includes('Empleado Demo'));

  const protectedResponse = await client.get('/admin/personal');
  assert.equal(protectedResponse.status, 302);
  assert.equal(
    protectedResponse.headers.get('location'),
    '/iniciar-sesion?returnTo=%2Fadmin%2Fpersonal',
  );
});

test('El registro de cliente guarda hash y normaliza los datos', async () => {
  const email = `${TEST_PREFIX}${RUN_ID}-cliente@panaderia.local`;
  const client = new HttpClient();

  const response = await client.post('/crear-cuenta', {
    name: '  Cliente   QA  ',
    email: email.toUpperCase(),
    phone: '418-123-4567',
    password: 'cliente_dev_123',
    password_confirm: 'cliente_dev_123',
  });

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/mi-perfil');

  const profile = await client.get('/mi-perfil');
  assert.equal(profile.status, 200);
  const profileHtml = await profile.text();
  assert.ok(profileHtml.includes('Cliente QA'));
  assert.ok(profileHtml.includes(email.toLowerCase()));
  assert.ok(profileHtml.includes('4181234567'));

  const stored = await query(
    `SELECT u.full_name, u.email, u.phone, u.password_hash, r.slug
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.email = $1`,
    [email.toLowerCase()],
  );

  assert.equal(stored.rowCount, 1);
  assert.equal(stored.rows[0].full_name, 'Cliente QA');
  assert.equal(stored.rows[0].email, email.toLowerCase());
  assert.equal(stored.rows[0].phone, '4181234567');
  assert.equal(stored.rows[0].slug, 'cliente');
  assert.match(stored.rows[0].password_hash, /^\$2[aby]\$/);
  assert.notEqual(stored.rows[0].password_hash, 'cliente_dev_123');

  const updateResponse = await client.post('/mi-perfil', {
    name: '  Cliente   Actualizado ',
    phone: '418-765-4321',
  });
  assert.equal(updateResponse.status, 302);
  assert.equal(updateResponse.headers.get('location'), '/mi-perfil');

  const updatedProfile = await client.get('/mi-perfil');
  assert.equal(updatedProfile.status, 200);
  const updatedProfileHtml = await updatedProfile.text();
  assert.ok(updatedProfileHtml.includes('value="Cliente Actualizado"'));
  assert.ok(updatedProfileHtml.includes('value="4187654321"'));
  assert.ok(updatedProfileHtml.includes(email.toLowerCase()));

  const invalidProfileUpdate = await client.post('/mi-perfil', {
    name: 'A',
    phone: '12',
  });
  assert.equal(invalidProfileUpdate.status, 400);
  const invalidProfileHtml = await invalidProfileUpdate.text();
  assert.ok(invalidProfileHtml.includes('El nombre debe tener entre 2 y 100 caracteres.'));
  assert.ok(invalidProfileHtml.includes('El teléfono debe tener entre 8 y 15 dígitos.'));

  const invalid = new HttpClient();
  const invalidResponse = await invalid.post('/crear-cuenta', {
    name: 'A',
    email: 'no-es-correo',
    phone: '12',
    password: 'corta',
    password_confirm: 'diferente',
  });

  assert.equal(invalidResponse.status, 400);
  const invalidHtml = await invalidResponse.text();
  assert.ok(invalidHtml.includes('El nombre debe tener entre 2 y 100 caracteres.'));
  assert.ok(invalidHtml.includes('Ingresa un correo electrónico válido.'));
  assert.ok(invalidHtml.includes('El teléfono debe tener entre 8 y 15 dígitos.'));
  assert.ok(invalidHtml.includes('La contraseña debe tener al menos 8 caracteres.'));
  assert.ok(invalidHtml.includes('Las contraseñas no coinciden.'));

  const duplicate = new HttpClient();
  const duplicateResponse = await duplicate.post('/crear-cuenta', {
    name: 'Cliente Duplicado',
    email,
    phone: '4181234567',
    password: 'cliente_dev_123',
    password_confirm: 'cliente_dev_123',
  });

  assert.equal(duplicateResponse.status, 409);
  assert.ok((await duplicateResponse.text()).includes('Ya existe una cuenta con ese correo electrónico.'));
});

test('El administrador lista, crea, edita y desactiva cuentas del personal', async () => {
  const { client: admin } = await loginAs('admin@panaderia.local');
  const staffEmail = `${TEST_PREFIX}${RUN_ID}-staff@panaderia.local`;

  const list = await admin.get('/admin/personal');
  assert.equal(list.status, 200);
  const listHtml = await list.text();
  assert.ok(listHtml.includes('Empleado Demo'));
  assert.ok(listHtml.includes('Cocina Demo'));
  assert.ok(!listHtml.includes('Cliente Demo'));

  const createResponse = await admin.post('/admin/personal', {
    name: 'QA Empleado',
    email: staffEmail,
    phone: '4181112233',
    role: 'empleado',
    password: 'staff_dev_123',
  });
  assert.equal(createResponse.status, 302);
  assert.equal(createResponse.headers.get('location'), '/admin/personal');

  const created = await query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.password_hash, r.slug
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.email = $1`,
    [staffEmail],
  );
  assert.equal(created.rowCount, 1);
  assert.equal(created.rows[0].full_name, 'QA Empleado');
  assert.equal(created.rows[0].slug, 'empleado');
  assert.equal(created.rows[0].is_active, true);
  assert.match(created.rows[0].password_hash, /^\$2[aby]\$/);

  const staffId = created.rows[0].id;

  const search = await admin.get(
    `/admin/personal?q=${encodeURIComponent(staffEmail)}`,
  );
  assert.equal(search.status, 200);
  const searchHtml = await search.text();
  assert.ok(searchHtml.includes('QA Empleado'));
  assert.ok(!searchHtml.includes('Empleado Demo'));

  const editPage = await admin.get(`/admin/personal?editar=${staffId}`);
  assert.equal(editPage.status, 200);
  const editHtml = await editPage.text();
  assert.ok(editHtml.includes('Editar cuenta'));
  assert.ok(editHtml.includes(staffEmail));

  const updateResponse = await admin.post(`/admin/personal/${staffId}`, {
    name: 'QA Cocina',
    email: staffEmail,
    phone: '4181112244',
    role: 'cocina',
    password: '',
  });
  assert.equal(updateResponse.status, 302);

  const updated = await query(
    `SELECT u.full_name, u.phone, r.slug
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = $1`,
    [staffId],
  );
  assert.equal(updated.rows[0].full_name, 'QA Cocina');
  assert.equal(updated.rows[0].phone, '4181112244');
  assert.equal(updated.rows[0].slug, 'cocina');

  const { client: staff } = await loginAs(staffEmail, 'staff_dev_123');
  const staffHome = await staff.get('/');
  const staffHomeHtml = await staffHome.text();
  assert.ok(staffHomeHtml.includes('QA Cocina'));
  assert.ok(staffHomeHtml.includes('Cocina'));

  const forbidden = await staff.post('/admin/personal', {
    name: 'Intruso',
    email: `${TEST_PREFIX}${RUN_ID}-intruso@panaderia.local`,
    phone: '4181112255',
    role: 'empleado',
    password: 'intruso_dev_123',
  });
  assert.equal(forbidden.status, 403);
  const intruder = await query('SELECT 1 FROM users WHERE email = $1', [
    `${TEST_PREFIX}${RUN_ID}-intruso@panaderia.local`,
  ]);
  assert.equal(intruder.rowCount, 0);

  const deactivate = await admin.post(`/admin/personal/${staffId}/estado`, {
    redirectTo: '/admin/personal',
  });
  assert.equal(deactivate.status, 302);

  const deactivated = await query(
    'SELECT is_active FROM users WHERE id = $1',
    [staffId],
  );
  assert.equal(deactivated.rows[0].is_active, false);

  const invalidated = await staff.get('/');
  assert.equal(invalidated.status, 200);
  const invalidatedHtml = await invalidated.text();
  assert.ok(invalidatedHtml.includes('Iniciar sesión'));
  assert.ok(!invalidatedHtml.includes('QA Cocina'));

  const invalidatedProtected = await staff.get('/admin/personal');
  assert.equal(invalidatedProtected.status, 302);

  const deactivatedLogin = new HttpClient();
  const deactivatedLoginResponse = await deactivatedLogin.post(
    '/iniciar-sesion',
    { email: staffEmail, password: 'staff_dev_123' },
  );
  assert.equal(deactivatedLoginResponse.status, 401);
  assert.ok(
    (await deactivatedLoginResponse.text()).includes(
      'Correo o contraseña incorrectos.',
    ),
  );

  const activate = await admin.post(`/admin/personal/${staffId}/estado`, {
    redirectTo: '/admin/personal',
  });
  assert.equal(activate.status, 302);

  const reactivated = await query(
    'SELECT is_active FROM users WHERE id = $1',
    [staffId],
  );
  assert.equal(reactivated.rows[0].is_active, true);

  const reactivatedLogin = await loginAs(staffEmail, 'staff_dev_123');
  assert.equal(reactivatedLogin.response.status, 302);

  const invalidCreate = await admin.post('/admin/personal', {
    name: 'X',
    email: 'correo-invalido',
    phone: '1',
    role: 'cliente',
    password: '123',
  });
  assert.equal(invalidCreate.status, 400);
  const invalidCreateHtml = await invalidCreate.text();
  assert.ok(invalidCreateHtml.includes('El nombre debe tener entre 2 y 100 caracteres.'));
  assert.ok(invalidCreateHtml.includes('Ingresa un correo electrónico válido.'));
  assert.ok(invalidCreateHtml.includes('El teléfono debe tener entre 8 y 15 dígitos.'));
  assert.ok(invalidCreateHtml.includes('La contraseña debe tener al menos 8 caracteres.'));
  assert.ok(invalidCreateHtml.includes('El rol seleccionado no es válido'));

  const adminRow = await query(
    "SELECT id FROM users WHERE email = 'admin@panaderia.local'",
  );
  const selfDeactivate = await admin.post(
    `/admin/personal/${adminRow.rows[0].id}/estado`,
    { redirectTo: '/admin/personal' },
  );
  assert.equal(selfDeactivate.status, 302);

  const selfPage = await admin.get('/admin/personal');
  assert.ok(
    (await selfPage.text()).includes('No puedes desactivar tu propia cuenta.'),
  );

  const beforeEvilOrigin = await query(
    'SELECT is_active FROM users WHERE id = $1',
    [staffId],
  );
  assert.equal(beforeEvilOrigin.rows[0].is_active, true);

  const evilOrigin = await admin.post(
    `/admin/personal/${staffId}/estado`,
    { redirectTo: '/admin/personal' },
    { Origin: 'https://evil.example' },
  );
  assert.equal(evilOrigin.status, 403);

  const afterEvilOrigin = await query(
    'SELECT is_active FROM users WHERE id = $1',
    [staffId],
  );
  assert.equal(afterEvilOrigin.rows[0].is_active, true);
});

test('La sesión autenticada queda persistida en PostgreSQL', async () => {
  const { client } = await loginAs('admin@panaderia.local');
  const cookie = client.cookies.get('panaderia.sid');
  assert.ok(cookie);

  const sid = sessionIdFromCookie(cookie);
  assert.ok(sid);

  const stored = await query('SELECT sess FROM session WHERE sid = $1', [sid]);
  assert.equal(stored.rowCount, 1);
  assert.equal(stored.rows[0].sess.user.email, 'admin@panaderia.local');
  assert.equal(stored.rows[0].sess.user.role, 'administrador');
  assert.equal(stored.rows[0].sess.cookie.originalMaxAge, 8 * 60 * 60 * 1000);
});
