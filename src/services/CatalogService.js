'use strict';

const Product = require('../models/Product');
const Category = require('../models/Category');
const Promotion = require('../models/Promotion');
const PricingService = require('./PricingService');
const { AppError } = require('../utils/errors');

function resolveCategory(categories, value) {
  if (value === undefined || value === null) {
    return null;
  }

  const text = String(value).trim();

  if (!text) {
    return null;
  }

  const numeric = Number.parseInt(text, 10);

  if (Number.isInteger(numeric) && String(numeric) === text) {
    return categories.find((category) => category.id === numeric) || null;
  }

  const lower = text.toLowerCase();
  return categories.find((category) => category.name.toLowerCase() === lower) || null;
}

async function listCategories() {
  return Category.listActive();
}

async function listProducts({ category = '', search = '' } = {}) {
  const categories = await Category.listActive();
  const selectedCategory = resolveCategory(categories, category);
  const term = String(search || '').trim().slice(0, 100);
  const rows = await Product.list({
    categoryId: selectedCategory ? selectedCategory.id : null,
    search: term,
  });

  return {
    categories,
    selectedCategory,
    search: term,
    products: rows.map(PricingService.priceProduct),
  };
}

async function listCatalog(options) {
  return listProducts(options);
}

async function getProduct(id) {
  const numeric = Number.parseInt(id, 10);

  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new AppError('PRODUCT_NOT_FOUND', 'El producto solicitado no existe.', {
      status: 404,
    });
  }

  const row = await Product.findById(numeric);

  if (!row) {
    throw new AppError(
      'PRODUCT_NOT_FOUND',
      'El producto solicitado no existe o ya no está disponible.',
      { status: 404 },
    );
  }

  return PricingService.priceProduct(row);
}

async function listPromotions() {
  const rows = await Promotion.listActive();

  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    description: row.description || '',
    discountPercent: Number(row.discount_percent),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    targetType: row.product_id ? 'producto' : 'categoria',
    productId: row.product_id ? Number(row.product_id) : null,
    categoryId: row.category_id ? Number(row.category_id) : null,
    productName: row.product_name || null,
    productStock: row.product_id ? Number(row.product_stock) : null,
    productActive: row.product_id ? row.product_active === true : null,
    categoryName: row.category_name || null,
    imageUrl: row.product_image || '',
    available:
      row.product_id !== null
        ? row.product_active === true && Number(row.product_stock) > 0
        : true,
  }));
}

module.exports = {
  listCatalog,
  listProducts,
  listCategories,
  getProduct,
  listPromotions,
};
