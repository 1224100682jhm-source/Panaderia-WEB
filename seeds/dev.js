'use strict';

const bcrypt = require('bcryptjs');
const { pool, waitForConnection } = require('../src/config/db');
const { isDevelopment, seed } = require('../src/config/env');

const ROLES = [
  {
    slug: 'cliente',
    name: 'Cliente',
    description: 'Consulta el catálogo y gestiona sus propios pedidos.',
  },
  {
    slug: 'empleado',
    name: 'Empleado',
    description: 'Gestiona pedidos y valida pagos.',
  },
  {
    slug: 'cocina',
    name: 'Cocina',
    description: 'Avanza la preparación de los pedidos.',
  },
  {
    slug: 'repartidor',
    name: 'Repartidor',
    description: 'Consulta y actualiza sus entregas asignadas.',
  },
  {
    slug: 'administrador',
    name: 'Administrador',
    description: 'Acceso total, personal, configuración y reportes.',
  },
];

const USERS = [
  {
    email: seed.adminEmail,
    role: 'administrador',
    fullName: 'Administrador Demo',
    phone: '4181234567',
    password: seed.adminPassword,
  },
  {
    email: 'empleado@panaderia.local',
    role: 'empleado',
    fullName: 'Empleado Demo',
    phone: '4181234568',
    password: seed.demoUserPassword,
  },
  {
    email: 'cocina@panaderia.local',
    role: 'cocina',
    fullName: 'Cocina Demo',
    phone: '4181234569',
    password: seed.demoUserPassword,
  },
  {
    email: 'repartidor@panaderia.local',
    role: 'repartidor',
    fullName: 'Repartidor Demo',
    phone: '4181234570',
    password: seed.demoUserPassword,
  },
  {
    email: 'cliente@panaderia.local',
    role: 'cliente',
    fullName: 'Cliente Demo',
    phone: '4181234571',
    password: seed.demoUserPassword,
  },
];

const CATEGORIES = [
  {
    name: 'Pan dulce',
    description: 'Panes y piezas de panadería dulce recién horneadas.',
  },
  {
    name: 'Pan salado',
    description: 'Pan de mesa, baguettes y piezas saladas.',
  },
  {
    name: 'Pasteles',
    description: 'Pasteles y postres para cualquier ocasión.',
  },
  {
    name: 'Bebidas',
    description: 'Bebidas para acompañar el pan.',
  },
];

const PRODUCTS = [
  {
    sku: 'PD-001',
    name: 'Concha de vainilla',
    category: 'Pan dulce',
    price: '15.00',
    description: 'Concha tradicional, suave y recién horneada.',
    image:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
  {
    sku: 'PS-004',
    name: 'Baguette tradicional',
    category: 'Pan salado',
    price: '25.00',
    description: 'Corteza crujiente y miga suave con masa madre.',
    image:
      'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
  {
    sku: 'PA-012',
    name: 'Pastel de tres leches',
    category: 'Pasteles',
    price: '100.00',
    description: 'Pastel esponjoso bañado en tres leches.',
    image:
      'https://images.unsplash.com/photo-1578985545062-69928b1d9587?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
  {
    sku: 'PD-020',
    name: 'Pan de muerto',
    category: 'Pan dulce',
    price: '32.00',
    description: 'Pan de temporada aromático y esponjoso.',
    image:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?q=80&w=600&auto=format&fit=crop',
    seasonal: true,
  },
  {
    sku: 'PD-005',
    name: 'Croissant de mantequilla',
    category: 'Pan dulce',
    price: '28.00',
    description: 'Hojaldrado artesanal preparado con mantequilla.',
    image:
      'https://images.unsplash.com/photo-1555507036-ab1f4038808a?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
  {
    sku: 'BE-001',
    name: 'Café',
    category: 'Bebidas',
    price: '35.00',
    description: 'Café caliente recién preparado.',
    image:
      'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
  {
    sku: 'BE-002',
    name: 'Chocolate caliente',
    category: 'Bebidas',
    price: '45.00',
    description: 'Chocolate caliente cremoso y aromático.',
    image:
      'https://images.unsplash.com/photo-1517578239113-b03992dcdd25?q=80&w=600&auto=format&fit=crop',
    seasonal: false,
  },
];

const INGREDIENTS = [
  { name: 'Harina de trigo', quantity: '8', unit: 'kg', minQuantity: '25' },
  { name: 'Mantequilla', quantity: '3', unit: 'kg', minQuantity: '10' },
  { name: 'Levadura', quantity: '1.2', unit: 'kg', minQuantity: '1' },
  { name: 'Azúcar', quantity: '40', unit: 'kg', minQuantity: '15' },
];

const BRANCH = {
  name: 'Sucursal Demo',
  address: 'Av. Hidalgo 123, Centro, Dolores Hidalgo, Gto.',
  phone: '4181234567',
  schedule: {
    monday: { open: '08:00', close: '20:00' },
    tuesday: { open: '08:00', close: '20:00' },
    wednesday: { open: '08:00', close: '20:00' },
    thursday: { open: '08:00', close: '20:00' },
    friday: { open: '08:00', close: '20:00' },
    saturday: { open: '08:00', close: '20:00' },
    sunday: null,
  },
};

const SETTINGS = [
  {
    key: 'business',
    value: {
      name: 'Panadería Dulces Delicias',
      currency: 'MXN',
      locale: 'es-MX',
      timezone: 'America/Mexico_City',
      simulated_data: true,
    },
  },
  {
    key: 'payments',
    value: {
      methods: ['transferencia', 'terminal'],
      terminal_requires: 'recogida',
      simulated: true,
      transfer_instructions:
        'Esta es una simulación local. No transfieras dinero real. Los datos bancarios son ficticios y solo sirven para probar el flujo de validación manual.',
    },
  },
  {
    key: 'contact',
    value: {
      email: 'contacto@panaderia.local',
      phone: '4181234567',
      address: 'Av. Hidalgo 123, Centro, Dolores Hidalgo, Gto.',
    },
  },
];

async function upsertRoles(client) {
  const roleIds = {};

  for (const role of ROLES) {
    const { rows } = await client.query(
      `INSERT INTO roles (slug, name, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (slug) DO UPDATE
         SET name = EXCLUDED.name,
             description = EXCLUDED.description
       RETURNING id`,
      [role.slug, role.name, role.description],
    );
    roleIds[role.slug] = rows[0].id;
  }

  return roleIds;
}

async function upsertUsers(client, roleIds) {
  const hashCache = new Map();

  for (const user of USERS) {
    let passwordHash = hashCache.get(user.password);
    if (!passwordHash) {
      passwordHash = await bcrypt.hash(user.password, 12);
      hashCache.set(user.password, passwordHash);
    }

    await client.query(
      `INSERT INTO users (role_id, full_name, email, phone, password_hash, is_active)
       VALUES ($1, $2, $3, $4, $5, true)
       ON CONFLICT (lower(email)) DO UPDATE
         SET role_id = EXCLUDED.role_id,
             full_name = EXCLUDED.full_name,
             phone = EXCLUDED.phone,
             password_hash = EXCLUDED.password_hash,
             is_active = true`,
      [
        roleIds[user.role],
        user.fullName,
        user.email.trim().toLowerCase(),
        user.phone,
        passwordHash,
      ],
    );
  }
}

async function upsertCategories(client) {
  const categoryIds = {};

  for (const category of CATEGORIES) {
    const { rows } = await client.query(
      `INSERT INTO categories (name, description, is_active)
       VALUES ($1, $2, true)
       ON CONFLICT (lower(name)) DO UPDATE
         SET description = EXCLUDED.description,
             is_active = true
       RETURNING id`,
      [category.name, category.description],
    );
    categoryIds[category.name] = rows[0].id;
  }

  return categoryIds;
}

async function upsertProducts(client, categoryIds) {
  const productIds = {};

  for (const product of PRODUCTS) {
    const { rows } = await client.query(
      `INSERT INTO products
         (sku, name, description, category_id, base_price, discount_percent, stock, min_stock, image_url, is_active, is_seasonal)
       VALUES ($1, $2, $3, $4, $5, 0, 20, 5, $6, true, $7)
       ON CONFLICT (sku) DO UPDATE
         SET name = EXCLUDED.name,
             description = EXCLUDED.description,
             category_id = EXCLUDED.category_id,
             base_price = EXCLUDED.base_price,
             stock = EXCLUDED.stock,
             min_stock = EXCLUDED.min_stock,
             image_url = EXCLUDED.image_url,
             is_active = true,
             is_seasonal = EXCLUDED.is_seasonal
       RETURNING id`,
      [
        product.sku,
        product.name,
        product.description,
        categoryIds[product.category],
        product.price,
        product.image,
        product.seasonal,
      ],
    );
    productIds[product.sku] = rows[0].id;
  }

  return productIds;
}

async function upsertPromotion(client, productIds) {
  const name = 'Mitad de precio en concha';
  const productId = productIds['PD-001'];
  const existing = await client.query(
    'SELECT id FROM promotions WHERE name = $1 LIMIT 1',
    [name],
  );

  if (existing.rowCount > 0) {
    await client.query(
      `UPDATE promotions
          SET description = $2,
              discount_percent = 50,
              starts_at = now() - interval '1 day',
              ends_at = now() + interval '30 days',
              product_id = $3,
              category_id = NULL,
              is_active = true
        WHERE id = $1`,
      [
        existing.rows[0].id,
        'Descuento porcentual ficticio de desarrollo en la concha de vainilla.',
        productId,
      ],
    );
  } else {
    await client.query(
      `INSERT INTO promotions
         (name, description, discount_percent, starts_at, ends_at, product_id, is_active)
       VALUES ($1, $2, 50, now() - interval '1 day', now() + interval '30 days', $3, true)`,
      [
        name,
        'Descuento porcentual ficticio de desarrollo en la concha de vainilla.',
        productId,
      ],
    );
  }
}

async function upsertIngredients(client) {
  const ingredientIds = {};

  for (const ingredient of INGREDIENTS) {
    const { rows } = await client.query(
      `INSERT INTO ingredients (name, quantity, unit, min_quantity, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (name) DO UPDATE
         SET quantity = EXCLUDED.quantity,
             unit = EXCLUDED.unit,
             min_quantity = EXCLUDED.min_quantity,
             is_active = true
       RETURNING id`,
      [
        ingredient.name,
        ingredient.quantity,
        ingredient.unit,
        ingredient.minQuantity,
      ],
    );
    ingredientIds[ingredient.name] = rows[0].id;

    const movement = await client.query(
      `SELECT id FROM inventory_movements
        WHERE ingredient_id = $1 AND reason = 'Seed inicial de desarrollo'
        LIMIT 1`,
      [rows[0].id],
    );

    if (movement.rowCount === 0) {
      await client.query(
        `INSERT INTO inventory_movements
           (ingredient_id, movement_type, quantity, previous_quantity, resulting_quantity, reason)
         VALUES ($1, 'entrada', $2, 0, $2, 'Seed inicial de desarrollo')`,
        [rows[0].id, ingredient.quantity],
      );
    }
  }

  return ingredientIds;
}

async function upsertBranch(client) {
  const { rows } = await client.query(
    `INSERT INTO branches (name, address, phone, schedule, is_active)
     VALUES ($1, $2, $3, $4::jsonb, true)
     ON CONFLICT (name) DO UPDATE
       SET address = EXCLUDED.address,
           phone = EXCLUDED.phone,
           schedule = EXCLUDED.schedule,
           is_active = true
     RETURNING id`,
    [BRANCH.name, BRANCH.address, BRANCH.phone, JSON.stringify(BRANCH.schedule)],
  );

  return rows[0].id;
}

async function upsertSettings(client) {
  for (const setting of SETTINGS) {
    await client.query(
      `INSERT INTO settings (key, value)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value`,
      [setting.key, JSON.stringify(setting.value)],
    );
  }
}

async function main() {
  if (!isDevelopment) {
    throw new Error(
      'El seed solo se ejecuta con NODE_ENV=development. No se crearon datos.',
    );
  }

  await waitForConnection();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const roleIds = await upsertRoles(client);
    await upsertUsers(client, roleIds);
    const categoryIds = await upsertCategories(client);
    const productIds = await upsertProducts(client, categoryIds);
    await upsertPromotion(client, productIds);
    await upsertIngredients(client);
    const branchId = await upsertBranch(client);
    await upsertSettings(client);

    await client.query('COMMIT');

    console.log('Seed de desarrollo aplicado correctamente:');
    console.log(`- ${ROLES.length} roles`);
    console.log(`- ${USERS.length} cuentas demo`);
    console.log(`- ${CATEGORIES.length} categorías`);
    console.log(`- ${PRODUCTS.length} productos con stock 20 y mínimo 5`);
    console.log(`- ${INGREDIENTS.length} materias primas`);
    console.log(`- Sucursal Demo (id ${branchId})`);
    console.log(`- ${SETTINGS.length} configuraciones`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Error al ejecutar el seed:', error.message);
  process.exit(1);
});
