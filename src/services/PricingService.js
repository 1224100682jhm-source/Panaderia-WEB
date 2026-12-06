'use strict';

const { round2, toNumber } = require('../utils/money');

function clampDiscount(value) {
  return Math.min(100, Math.max(0, toNumber(value)));
}

// Regla única de precios: se toma el mayor descuento válido entre el descuento
// propio del producto y la mejor promoción vigente. No se acumulan.
function bestDiscount(product) {
  return Math.max(
    clampDiscount(product.discount_percent),
    clampDiscount(product.promotion_discount_percent),
  );
}

function priceProduct(row) {
  const basePrice = round2(row.base_price);
  const discountPercent = round2(bestDiscount(row));
  const finalPrice = round2(basePrice * (1 - discountPercent / 100));
  const stock = Math.max(0, Number.parseInt(row.stock, 10) || 0);

  return {
    id: Number(row.id),
    sku: row.sku,
    name: row.name,
    description: row.description || '',
    categoryId: Number(row.category_id),
    categoryName: row.category_name || '',
    basePrice,
    discountPercent,
    discountAmount: round2(basePrice - finalPrice),
    finalPrice,
    hasDiscount: discountPercent > 0,
    promotionName: row.promotion_name || null,
    stock,
    minStock: Math.max(0, Number.parseInt(row.min_stock, 10) || 0),
    available: row.is_active !== false && stock > 0,
    isActive: row.is_active !== false,
    isSeasonal: row.is_seasonal === true,
    imageUrl: row.image_url || '',
  };
}

function lineTotal(unitPrice, quantity) {
  return round2(toNumber(unitPrice) * toNumber(quantity));
}

module.exports = {
  bestDiscount,
  priceProduct,
  lineTotal,
};
