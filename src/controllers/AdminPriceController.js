'use strict';

const AdminCatalogService = require('../services/AdminCatalogService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { isAppError } = require('../utils/errors');

const TITLE = 'Precios y promociones';

async function loadData() {
  const [products, promotions] = await Promise.all([
    AdminCatalogService.listPrices(),
    AdminCatalogService.listPromotions({}),
  ]);

  return { products, promotions };
}

function renderPage(res, { status = 200, products, promotions, prices, errors = {}, formError = null }) {
  return res.status(status).render('admin/prices', {
    title: TITLE,
    products,
    promotions,
    prices,
    errors,
    formError,
  });
}

async function index(req, res, next) {
  try {
    const data = await loadData();
    const prices = new Map(
      data.products.map((product) => [
        String(product.id),
        {
          basePrice: product.basePrice.toFixed(2),
          discountPercent: String(product.discountPercent),
        },
      ]),
    );

    return renderPage(res, { ...data, prices });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  const id = req.params.id;
  const errors = collectErrors(req);
  const prices = new Map([
    [
      String(id),
      {
        basePrice: typeof req.body.basePrice === 'string' ? req.body.basePrice : '',
        discountPercent:
          typeof req.body.discountPercent === 'string'
            ? req.body.discountPercent
            : '',
      },
    ],
  ]);

  let data;

  try {
    data = await loadData();
  } catch (error) {
    return next(error);
  }

  if (hasErrors(errors)) {
    return renderPage(res, {
      status: 400,
      ...data,
      prices,
      errors,
    });
  }

  try {
    const product = await AdminCatalogService.updatePrice(id, {
      basePrice: req.body.basePrice,
      discountPercent: req.body.discountPercent,
    });
    req.flash('success', `Se actualizó el precio de ${product.name}.`);
    return res.redirect('/admin/precios');
  } catch (error) {
    if (isAppError(error)) {
      try {
        return renderPage(res, {
          status: error.status,
          ...data,
          prices,
          formError: error.message,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

module.exports = { index, update };
