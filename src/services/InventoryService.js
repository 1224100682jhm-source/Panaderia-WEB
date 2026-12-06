'use strict';

const Ingredient = require('../models/Ingredient');
const InventoryMovement = require('../models/InventoryMovement');
const Product = require('../models/Product');
const { withTransaction } = require('../config/db');
const { AppError } = require('../utils/errors');
const { collapseSpaces } = require('../utils/normalize');
const { round3 } = require('../utils/quantities');

const MOVEMENT_TYPES = Object.freeze([
  'entrada',
  'salida',
  'merma',
  'ajuste',
]);

const MOVEMENT_TYPE_LABELS = Object.freeze({
  entrada: 'Entrada',
  salida: 'Salida',
  merma: 'Merma',
  ajuste: 'Ajuste',
});

function validId(value) {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function ingredientNotFound() {
  return new AppError(
    'INGREDIENT_NOT_FOUND',
    'La materia prima solicitada no existe.',
    { status: 404 },
  );
}

function duplicateIngredient() {
  return new AppError(
    'DUPLICATE_INGREDIENT',
    'Ya existe una materia prima con ese nombre.',
    { status: 409 },
  );
}

function mapIngredient(row) {
  const quantity = round3(row.quantity);
  const minQuantity = round3(row.min_quantity);
  const isActive = row.is_active === true;
  const out = isActive && quantity <= 0;
  const low = isActive && quantity <= minQuantity;
  const levelPercent =
    minQuantity > 0
      ? Math.min(100, Math.max(0, Math.round((quantity / minQuantity) * 100)))
      : quantity > 0
        ? 100
        : 0;

  return {
    id: Number(row.id),
    name: row.name,
    quantity,
    unit: row.unit,
    minQuantity,
    isActive,
    out,
    low,
    levelPercent,
    statusLabel: out ? 'Agotado' : low ? 'Bajo mínimo' : 'Óptimo',
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function mapMovement(row) {
  return {
    id: Number(row.id),
    ingredientId: Number(row.ingredient_id),
    ingredientName: row.ingredient_name,
    unit: row.ingredient_unit,
    type: row.movement_type,
    typeLabel: MOVEMENT_TYPE_LABELS[row.movement_type] || row.movement_type,
    quantity: round3(row.quantity),
    previousQuantity: round3(row.previous_quantity),
    resultingQuantity: round3(row.resulting_quantity),
    reason: row.reason || '',
    createdByName: row.created_by_name || 'Sistema',
    createdAt: row.created_at,
  };
}

function normalizeIngredient(input) {
  const name = collapseSpaces(input.name);
  const unit = collapseSpaces(input.unit);
  const minQuantity = round3(input.minQuantity);

  if (!Number.isFinite(minQuantity) || minQuantity < 0 || minQuantity > 999999999) {
    throw new AppError(
      'INVALID_INGREDIENT',
      'El mínimo debe ser un número mayor o igual a cero.',
      { status: 400 },
    );
  }

  if (!name || unit.length === 0 || unit.length > 10) {
    throw new AppError(
      'INVALID_INGREDIENT',
      'Indica un nombre y una unidad de hasta 10 caracteres.',
      { status: 400 },
    );
  }

  return { name, unit, minQuantity };
}

async function list({
  search = '',
  status = '',
  page = 1,
  perPage = 15,
} = {}) {
  const { rows, total } = await Ingredient.list({
    search,
    status,
    page,
    perPage,
  });
  const [summary, lowIngredients, lowProducts, recentRows] =
    await Promise.all([
      Ingredient.summary(),
      Ingredient.listLowStock(),
      Product.listLowStock(),
      InventoryMovement.listRecent({ limit: 8 }),
    ]);

  return {
    ingredients: rows.map(mapIngredient),
    total,
    summary: {
      active: Number(summary.active_count),
      inactive: Number(summary.inactive_count),
      low: Number(summary.low_count),
      out: Number(summary.out_count),
      productsLow: lowProducts.length,
    },
    alerts: {
      ingredients: lowIngredients.map(mapIngredient),
      products: lowProducts.map((row) => ({
        id: Number(row.id),
        sku: row.sku,
        name: row.name,
        stock: Number(row.stock),
        minStock: Number(row.min_stock),
        categoryName: row.category_name,
      })),
    },
    recentMovements: recentRows.map(mapMovement),
  };
}

async function getIngredient(id) {
  const numeric = validId(id);

  if (!numeric) {
    throw ingredientNotFound();
  }

  const row = await Ingredient.findById(numeric);

  if (!row) {
    throw ingredientNotFound();
  }

  return mapIngredient(row);
}

async function listActiveIngredients() {
  const { rows } = await Ingredient.list({
    status: 'active',
    page: 1,
    perPage: 500,
  });

  return rows.map(mapIngredient);
}

async function createIngredient({
  name,
  unit,
  quantity = 0,
  minQuantity = 0,
  actorId = null,
}) {
  const values = normalizeIngredient({ name, unit, minQuantity });
  const initialQuantity = round3(quantity);

  if (
    !Number.isFinite(initialQuantity) ||
    initialQuantity < 0 ||
    initialQuantity > 999999999
  ) {
    throw new AppError(
      'INVALID_INGREDIENT',
      'La cantidad inicial debe ser un número mayor o igual a cero.',
      { status: 400 },
    );
  }

  if (await Ingredient.nameExists(values.name)) {
    throw duplicateIngredient();
  }

  try {
    return await withTransaction(async (client) => {
      const row = await Ingredient.create({
        ...values,
        quantity: initialQuantity,
        client,
      });

      if (initialQuantity > 0) {
        await InventoryMovement.create(client, {
          ingredientId: row.id,
          movementType: 'entrada',
          quantity: initialQuantity,
          previousQuantity: 0,
          resultingQuantity: initialQuantity,
          reason: 'Inventario inicial',
          createdBy: actorId,
        });
      }

      return mapIngredient(row);
    });
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateIngredient();
    }
    throw error;
  }
}

async function updateIngredient(id, { name, unit, minQuantity }) {
  const existing = await getIngredient(id);
  const values = normalizeIngredient({ name, unit, minQuantity });

  if (await Ingredient.nameExists(values.name, existing.id)) {
    throw duplicateIngredient();
  }

  try {
    const row = await Ingredient.update({
      id: existing.id,
      ...values,
      isActive: existing.isActive,
    });
    return mapIngredient(row);
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateIngredient();
    }
    throw error;
  }
}

async function toggleIngredient(id) {
  const ingredient = await getIngredient(id);
  const row = await Ingredient.setActive(
    ingredient.id,
    !ingredient.isActive,
  );
  return mapIngredient(row);
}

async function registerMovement({
  ingredientId,
  type,
  quantity,
  reason = '',
  actorId = null,
}) {
  const numericId = validId(ingredientId);

  if (!numericId) {
    throw ingredientNotFound();
  }

  if (!MOVEMENT_TYPES.includes(type)) {
    throw new AppError(
      'INVALID_MOVEMENT',
      'Selecciona un tipo de movimiento válido.',
      { status: 400 },
    );
  }

  const amount = round3(quantity);

  if (!Number.isFinite(amount) || amount < 0 || amount > 999999999) {
    throw new AppError(
      'INVALID_MOVEMENT',
      'La cantidad debe ser un número mayor o igual a cero.',
      { status: 400 },
    );
  }

  return withTransaction(async (client) => {
    const row = await Ingredient.findById(numericId, {
      client,
      forUpdate: true,
    });

    if (!row) {
      throw ingredientNotFound();
    }

    if (!row.is_active) {
      throw new AppError(
        'INGREDIENT_INACTIVE',
        'La materia prima está inactiva. Actívala antes de registrar movimientos.',
        { status: 409 },
      );
    }

    const previousQuantity = round3(row.quantity);
    let resultingQuantity;
    let movementQuantity;

    if (type === 'entrada') {
      if (amount <= 0) {
        throw new AppError(
          'INVALID_MOVEMENT',
          'La cantidad de entrada debe ser mayor a cero.',
          { status: 400 },
        );
      }
      resultingQuantity = round3(previousQuantity + amount);
      movementQuantity = amount;
    } else if (type === 'salida' || type === 'merma') {
      if (amount <= 0) {
        throw new AppError(
          'INVALID_MOVEMENT',
          'La cantidad debe ser mayor a cero.',
          { status: 400 },
        );
      }
      if (amount > previousQuantity) {
        throw new AppError(
          'INSUFFICIENT_INGREDIENT',
          `Solo hay ${previousQuantity} ${row.unit} de ${row.name}.`,
          { status: 409 },
        );
      }
      resultingQuantity = round3(previousQuantity - amount);
      movementQuantity = amount;
    } else {
      // En un ajuste la cantidad capturada es el nuevo saldo del insumo.
      if (Math.abs(amount - previousQuantity) < 0.0005) {
        throw new AppError(
          'INVALID_MOVEMENT',
          'La cantidad nueva debe ser diferente a la existencia actual.',
          { status: 400 },
        );
      }
      resultingQuantity = amount;
      movementQuantity = round3(Math.abs(previousQuantity - resultingQuantity));
    }

    await Ingredient.updateQuantity(client, numericId, resultingQuantity);
    await InventoryMovement.create(client, {
      ingredientId: numericId,
      movementType: type,
      quantity: movementQuantity,
      previousQuantity,
      resultingQuantity,
      reason: collapseSpaces(reason) || null,
      createdBy: actorId,
    });

    const saved = await Ingredient.findById(numericId, { client });

    return {
      ingredient: mapIngredient(saved),
      movement: {
        type,
        typeLabel: MOVEMENT_TYPE_LABELS[type],
        quantity: movementQuantity,
        previousQuantity,
        resultingQuantity,
      },
    };
  });
}

module.exports = {
  MOVEMENT_TYPES,
  MOVEMENT_TYPE_LABELS,
  list,
  getIngredient,
  listActiveIngredients,
  createIngredient,
  updateIngredient,
  toggleIngredient,
  registerMovement,
};
