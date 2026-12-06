'use strict';

const Product = require('../models/Product');
const Category = require('../models/Category');
const Promotion = require('../models/Promotion');
const PricingService = require('./PricingService');
const { AppError } = require('../utils/errors');
const { round2 } = require('../utils/money');
const { collapseSpaces } = require('../utils/normalize');

const PROMOTION_STATUS_LABELS = Object.freeze({
  active: 'Vigente',
  scheduled: 'Programada',
  expired: 'Vencida',
  paused: 'Pausada',
});

function invalidProduct(message) {
  return new AppError('INVALID_PRODUCT_DATA', message, { status: 400 });
}

function productNotFound() {
  return new AppError(
    'PRODUCT_NOT_FOUND',
    'El producto solicitado no existe.',
    { status: 404 },
  );
}

function categoryNotFound() {
  return new AppError(
    'CATEGORY_NOT_FOUND',
    'La categoría solicitada no existe.',
    { status: 404 },
  );
}

function promotionNotFound() {
  return new AppError(
    'PROMOTION_NOT_FOUND',
    'La promoción solicitada no existe.',
    { status: 404 },
  );
}

function duplicateSku() {
  return new AppError(
    'DUPLICATE_SKU',
    'Ya existe un producto con ese SKU.',
    { status: 409 },
  );
}

function duplicateCategory() {
  return new AppError(
    'DUPLICATE_CATEGORY',
    'Ya existe una categoría con ese nombre.',
    { status: 409 },
  );
}

function validId(value) {
  const id = Number.parseInt(value, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function mapCategory(row) {
  return {
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    isActive: row.is_active !== undefined ? row.is_active === true : row.isActive === true,
    productCount:
      row.product_count !== undefined
        ? Number(row.product_count)
        : Number(row.productCount || 0),
    activeProductCount:
      row.active_product_count !== undefined
        ? Number(row.active_product_count)
        : Number(row.activeProductCount || 0),
    createdAt: row.created_at || row.createdAt || null,
  };
}

function mapPromotion(row) {
  const now = new Date();
  const startsAt = row.starts_at ? new Date(row.starts_at) : null;
  const endsAt = row.ends_at ? new Date(row.ends_at) : null;
  let status = 'active';

  if (row.is_active !== true) {
    status = 'paused';
  } else if (startsAt && startsAt > now) {
    status = 'scheduled';
  } else if (endsAt && endsAt < now) {
    status = 'expired';
  }

  const targetType = row.product_id ? 'producto' : 'categoria';

  return {
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    discountPercent: Number(row.discount_percent),
    startsAt,
    endsAt,
    isActive: row.is_active === true,
    status,
    statusLabel: PROMOTION_STATUS_LABELS[status],
    targetType,
    productId: row.product_id === null ? null : Number(row.product_id),
    categoryId: row.category_id === null ? null : Number(row.category_id),
    productName: row.product_name || null,
    productCategoryName: row.product_category_name || null,
    categoryName: row.target_category_name || null,
    targetName:
      targetType === 'producto'
        ? row.product_name || 'Producto eliminado'
        : row.target_category_name || 'Categoría eliminada',
    targetDetail:
      targetType === 'producto'
        ? row.product_category_name || ''
        : 'Toda la categoría',
    targetAvailable:
      targetType === 'producto'
        ? row.product_active === true && Number(row.product_stock) > 0
        : row.category_active === true,
    createdAt: row.created_at || null,
  };
}

function normalizeProduct(input) {
  const categoryId = validId(input.categoryId);
  const basePrice = round2(input.basePrice);
  const discountPercent = round2(input.discountPercent);
  const stock = Number(input.stock);
  const minStock = Number(input.minStock);

  if (!categoryId) {
    throw new AppError(
      'CATEGORY_INVALID',
      'Selecciona una categoría válida.',
      { status: 400 },
    );
  }

  if (!Number.isFinite(basePrice) || basePrice < 0 || basePrice > 999999.99) {
    throw invalidProduct('El precio debe estar entre 0 y 999999.99.');
  }

  if (
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw invalidProduct('El descuento debe estar entre 0 y 100 %.');
  }

  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
    throw invalidProduct(
      'Las existencias deben ser un entero entre 0 y 1000000.',
    );
  }

  if (!Number.isInteger(minStock) || minStock < 0 || minStock > 1000000) {
    throw invalidProduct(
      'El mínimo de existencias debe ser un entero entre 0 y 1000000.',
    );
  }

  return {
    sku: String(input.sku || '').trim().toUpperCase(),
    name: collapseSpaces(input.name),
    description: collapseSpaces(input.description),
    categoryId,
    basePrice,
    discountPercent,
    stock,
    minStock,
    imageUrl: String(input.imageUrl || '').trim(),
    isSeasonal: input.isSeasonal === true || input.isSeasonal === 'true' || input.isSeasonal === 'on',
    isActive:
      input.isActive === undefined
        ? true
        : input.isActive === true || input.isActive === 'true',
  };
}

async function getProduct(id) {
  const numeric = validId(id);

  if (!numeric) {
    throw productNotFound();
  }

  const row = await Product.findById(numeric, { includeInactive: true });

  if (!row) {
    throw productNotFound();
  }

  return PricingService.priceProduct(row);
}

async function listProducts({
  search = '',
  categoryId = null,
  status = '',
  page = 1,
  perPage = 10,
} = {}) {
  const categories = (await Category.listAdmin({})).map(mapCategory);
  const numericCategory = validId(categoryId);
  const { rows, total } = await Product.listAdmin({
    search,
    categoryId: numericCategory,
    status,
    page,
    perPage,
  });

  return {
    products: rows.map(PricingService.priceProduct),
    categories,
    total,
  };
}

async function createProduct(input) {
  const values = normalizeProduct(input);
  const category = await Category.findById(values.categoryId);

  if (!category) {
    throw new AppError(
      'CATEGORY_INVALID',
      'La categoría seleccionada no existe.',
      { status: 400 },
    );
  }

  if (await Product.skuExists(values.sku)) {
    throw duplicateSku();
  }

  try {
    const row = await Product.create(values);
    return PricingService.priceProduct(row);
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateSku();
    }
    throw error;
  }
}

async function updateProduct(id, input) {
  const numeric = validId(id);

  if (!numeric) {
    throw productNotFound();
  }

  const existing = await Product.findById(numeric, { includeInactive: true });

  if (!existing) {
    throw productNotFound();
  }

  const values = normalizeProduct({
    ...input,
    isActive:
      input.isActive === undefined ? existing.is_active === true : input.isActive,
  });

  if (!(await Category.findById(values.categoryId))) {
    throw new AppError(
      'CATEGORY_INVALID',
      'La categoría seleccionada no existe.',
      { status: 400 },
    );
  }

  if (await Product.skuExists(values.sku, numeric)) {
    throw duplicateSku();
  }

  try {
    const row = await Product.update({ id: numeric, ...values });
    return PricingService.priceProduct(row);
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateSku();
    }
    throw error;
  }
}

async function toggleProduct(id) {
  const product = await getProduct(id);
  const row = await Product.setActive(product.id, !product.isActive);

  return PricingService.priceProduct(row);
}

async function listPrices() {
  const { rows } = await Product.listAdmin({
    page: 1,
    perPage: 500,
  });

  return rows.map(PricingService.priceProduct);
}

async function updatePrice(id, { basePrice, discountPercent }) {
  const product = await getProduct(id);
  const price = round2(basePrice);
  const discount = round2(discountPercent);

  if (!Number.isFinite(price) || price < 0 || price > 999999.99) {
    throw invalidProduct('El precio debe estar entre 0 y 999999.99.');
  }

  if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
    throw invalidProduct('El descuento debe estar entre 0 y 100 %.');
  }

  const row = await Product.updatePrice(product.id, {
    basePrice: price,
    discountPercent: discount,
  });

  return PricingService.priceProduct(row);
}

async function listCategories({ search = '', status = '' } = {}) {
  const rows = await Category.listAdmin({ search, status });
  return rows.map(mapCategory);
}

async function getCategory(id) {
  const numeric = validId(id);

  if (!numeric) {
    throw categoryNotFound();
  }

  const row = await Category.findById(numeric);

  if (!row) {
    throw categoryNotFound();
  }

  return mapCategory(row);
}

async function createCategory({ name, description = '' }) {
  const normalizedName = collapseSpaces(name);

  if (await Category.nameExists(normalizedName)) {
    throw duplicateCategory();
  }

  try {
    const row = await Category.create({
      name: normalizedName,
      description: collapseSpaces(description),
    });
    return mapCategory(row);
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateCategory();
    }
    throw error;
  }
}

async function updateCategory(id, { name, description = '' }) {
  const existing = await getCategory(id);
  const normalizedName = collapseSpaces(name);

  if (await Category.nameExists(normalizedName, existing.id)) {
    throw duplicateCategory();
  }

  try {
    const row = await Category.update({
      id: existing.id,
      name: normalizedName,
      description: collapseSpaces(description),
    });
    return mapCategory(row);
  } catch (error) {
    if (error.code === '23505') {
      throw duplicateCategory();
    }
    throw error;
  }
}

async function toggleCategory(id) {
  const category = await getCategory(id);
  const row = await Category.setActive(category.id, !category.isActive);
  return mapCategory(row);
}

async function listPromotions({
  search = '',
  status = '',
  targetType = '',
} = {}) {
  const rows = await Promotion.listAdmin({ search, status, targetType });
  return rows.map(mapPromotion);
}

async function getPromotion(id) {
  const numeric = validId(id);

  if (!numeric) {
    throw promotionNotFound();
  }

  const row = await Promotion.findById(numeric);

  if (!row) {
    throw promotionNotFound();
  }

  return mapPromotion(row);
}

function normalizePromotion(input) {
  const targetType =
    input.targetType === 'producto' ? 'producto' : 'categoria';
  const discountPercent = round2(input.discountPercent);

  if (
    !Number.isFinite(discountPercent) ||
    discountPercent < 0 ||
    discountPercent > 100
  ) {
    throw new AppError(
      'INVALID_PROMOTION',
      'El descuento debe estar entre 0 y 100 %.',
      { status: 400 },
    );
  }

  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);

  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime())
  ) {
    throw new AppError(
      'INVALID_PROMOTION',
      'Indica una fecha de inicio y una de fin válidas.',
      { status: 400 },
    );
  }

  if (endsAt <= startsAt) {
    throw new AppError(
      'INVALID_PROMOTION',
      'La fecha de fin debe ser posterior a la fecha de inicio.',
      { status: 400 },
    );
  }

  const productId =
    targetType === 'producto' ? validId(input.targetProductId) : null;
  const categoryId =
    targetType === 'categoria' ? validId(input.targetCategoryId) : null;

  if (targetType === 'producto' && !productId) {
    throw new AppError(
      'INVALID_PROMOTION_TARGET',
      'Selecciona un producto para la promoción.',
      { status: 400 },
    );
  }

  if (targetType === 'categoria' && !categoryId) {
    throw new AppError(
      'INVALID_PROMOTION_TARGET',
      'Selecciona una categoría para la promoción.',
      { status: 400 },
    );
  }

  return {
    name: collapseSpaces(input.name),
    description: collapseSpaces(input.description),
    discountPercent,
    startsAt,
    endsAt,
    productId,
    categoryId,
    isActive:
      input.isActive === undefined
        ? true
        : input.isActive === true || input.isActive === 'true',
  };
}

async function assertPromotionTarget(values) {
  if (values.productId) {
    const product = await Product.findById(values.productId, {
      includeInactive: true,
    });

    if (!product) {
      throw new AppError(
        'INVALID_PROMOTION_TARGET',
        'El producto seleccionado no existe.',
        { status: 400 },
      );
    }
  }

  if (values.categoryId) {
    const category = await Category.findById(values.categoryId);

    if (!category) {
      throw new AppError(
        'INVALID_PROMOTION_TARGET',
        'La categoría seleccionada no existe.',
        { status: 400 },
      );
    }
  }
}

async function createPromotion(input) {
  const values = normalizePromotion(input);
  await assertPromotionTarget(values);
  const row = await Promotion.create(values);
  return mapPromotion(row);
}

async function updatePromotion(id, input) {
  const existing = await getPromotion(id);
  const values = normalizePromotion({
    ...input,
    isActive:
      input.isActive === undefined ? existing.isActive : input.isActive,
  });
  await assertPromotionTarget(values);
  const row = await Promotion.update({ id: existing.id, ...values });
  return mapPromotion(row);
}

async function togglePromotion(id) {
  const promotion = await getPromotion(id);
  const row = await Promotion.setActive(
    promotion.id,
    !promotion.isActive,
  );
  return mapPromotion(row);
}

module.exports = {
  PROMOTION_STATUS_LABELS,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  toggleProduct,
  listPrices,
  updatePrice,
  listCategories,
  getCategory,
  createCategory,
  updateCategory,
  toggleCategory,
  listPromotions,
  getPromotion,
  createPromotion,
  updatePromotion,
  togglePromotion,
};
