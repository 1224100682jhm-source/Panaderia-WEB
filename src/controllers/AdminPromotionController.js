'use strict';

const AdminCatalogService = require('../services/AdminCatalogService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { toDateTimeLocal } = require('../utils/dates');
const { isAppError } = require('../utils/errors');

const TITLE = 'Promociones';
const STATUSES = ['', 'active', 'scheduled', 'expired', 'paused'];
const TARGETS = ['', 'producto', 'categoria'];

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  return {
    search,
    status: STATUSES.includes(query.estado) ? query.estado : '',
    targetType: TARGETS.includes(query.tipo) ? query.tipo : '',
  };
}

function buildListUrl(filters) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set('q', filters.search);
  }
  if (filters.status) {
    params.set('estado', filters.status);
  }
  if (filters.targetType) {
    params.set('tipo', filters.targetType);
  }

  const queryString = params.toString();
  return queryString
    ? `/admin/promociones?${queryString}`
    : '/admin/promociones';
}

function nowLocal() {
  return toDateTimeLocal(new Date());
}

function emptyValues() {
  return {
    name: '',
    description: '',
    discountPercent: '10',
    startsAt: nowLocal(),
    endsAt: toDateTimeLocal(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
    targetType: 'producto',
    targetProductId: '',
    targetCategoryId: '',
  };
}

function formValues(body) {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    description: typeof body.description === 'string' ? body.description : '',
    discountPercent:
      typeof body.discountPercent === 'string' ? body.discountPercent : '',
    startsAt: typeof body.startsAt === 'string' ? body.startsAt : '',
    endsAt: typeof body.endsAt === 'string' ? body.endsAt : '',
    targetType: body.targetType === 'categoria' ? 'categoria' : 'producto',
    targetProductId:
      typeof body.targetProductId === 'string' ? body.targetProductId : '',
    targetCategoryId:
      typeof body.targetCategoryId === 'string' ? body.targetCategoryId : '',
  };
}

function valuesFromPromotion(promotion) {
  return {
    name: promotion.name,
    description: promotion.description,
    discountPercent: String(promotion.discountPercent),
    startsAt: toDateTimeLocal(promotion.startsAt),
    endsAt: toDateTimeLocal(promotion.endsAt),
    targetType: promotion.targetType,
    targetProductId: promotion.productId ? String(promotion.productId) : '',
    targetCategoryId: promotion.categoryId ? String(promotion.categoryId) : '',
  };
}

function emptyForm() {
  return {
    open: false,
    mode: 'create',
    values: emptyValues(),
    errors: {},
    formError: null,
    editingPromotion: null,
  };
}

async function loadOptions() {
  const [products, categories] = await Promise.all([
    AdminCatalogService.listPrices(),
    AdminCatalogService.listCategories({}),
  ]);

  return {
    products,
    categories,
  };
}

function renderPage(res, { status = 200, list, filters, form, options }) {
  return res.status(status).render('admin/promotions', {
    title: TITLE,
    ...list,
    filters,
    form,
    ...options,
    emptyFilters: Boolean(
      filters.search || filters.status || filters.targetType,
    ),
  });
}

async function renderFormError(
  res,
  {
    mode,
    values,
    errors,
    formError = null,
    editingPromotion = null,
    status = 400,
  },
) {
  const filters = { search: '', status: '', targetType: '' };
  const [promotions, options] = await Promise.all([
    AdminCatalogService.listPromotions(filters),
    loadOptions(),
  ]);

  return renderPage(res, {
    status,
    list: { promotions },
    filters,
    form: {
      open: true,
      mode,
      values,
      errors,
      formError,
      editingPromotion,
    },
    options,
  });
}

function serviceErrors(error) {
  if (error.code === 'INVALID_PROMOTION_TARGET') {
    return { errors: { targetProductId: error.message }, formError: null };
  }

  return { errors: {}, formError: error.message };
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const [promotions, options] = await Promise.all([
      AdminCatalogService.listPromotions(filters),
      loadOptions(),
    ]);
    const form = emptyForm();

    if (req.query.nuevo === '1') {
      form.open = true;
      if (options.products.length > 0) {
        form.values.targetProductId = String(options.products[0].id);
      }
      if (options.categories.length > 0) {
        form.values.targetCategoryId = String(options.categories[0].id);
      }
    } else if (req.query.editar) {
      try {
        const promotion = await AdminCatalogService.getPromotion(req.query.editar);
        form.open = true;
        form.mode = 'edit';
        form.values = valuesFromPromotion(promotion);
        form.editingPromotion = promotion;
      } catch (error) {
        if (isAppError(error)) {
          req.flash('error', error.message);
          return res.redirect(buildListUrl(filters));
        }
        throw error;
      }
    }

    return renderPage(res, {
      list: { promotions },
      filters,
      form,
      options,
    });
  } catch (error) {
    return next(error);
  }
}

async function store(req, res, next) {
  const values = formValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderFormError(res, {
        mode: 'create',
        values,
        errors,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const promotion = await AdminCatalogService.createPromotion({
      name: req.body.name,
      description: req.body.description,
      discountPercent: req.body.discountPercent,
      startsAt: req.body.startsAt,
      endsAt: req.body.endsAt,
      targetType: req.body.targetType,
      targetProductId: req.body.targetProductId,
      targetCategoryId: req.body.targetCategoryId,
    });
    req.flash('success', `Se creó la promoción ${promotion.name}.`);
    return res.redirect('/admin/promociones');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderFormError(res, {
          mode: 'create',
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          status: error.status,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

async function update(req, res, next) {
  let editingPromotion;

  try {
    editingPromotion = await AdminCatalogService.getPromotion(req.params.id);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/admin/promociones');
    }
    return next(error);
  }

  const values = formValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderFormError(res, {
        mode: 'edit',
        values,
        errors,
        editingPromotion,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const promotion = await AdminCatalogService.updatePromotion(
      editingPromotion.id,
      {
        name: req.body.name,
        description: req.body.description,
        discountPercent: req.body.discountPercent,
        startsAt: req.body.startsAt,
        endsAt: req.body.endsAt,
        targetType: req.body.targetType,
        targetProductId: req.body.targetProductId,
        targetCategoryId: req.body.targetCategoryId,
      },
    );
    req.flash('success', `Se actualizó la promoción ${promotion.name}.`);
    return res.redirect('/admin/promociones');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderFormError(res, {
          mode: 'edit',
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          editingPromotion,
          status: error.status,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

async function toggle(req, res, next) {
  const redirectTo = safeReturnTo(req.body.redirectTo, '/admin/promociones');

  try {
    const promotion = await AdminCatalogService.togglePromotion(req.params.id);
    req.flash(
      'success',
      promotion.isActive
        ? `La promoción ${promotion.name} quedó activa.`
        : `La promoción ${promotion.name} quedó pausada.`,
    );
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
    } else {
      return next(error);
    }
  }

  return res.redirect(redirectTo);
}

module.exports = {
  index,
  store,
  update,
  toggle,
};
