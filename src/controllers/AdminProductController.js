'use strict';

const AdminCatalogService = require('../services/AdminCatalogService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { isAppError } = require('../utils/errors');

const PER_PAGE = 10;
const TITLE = 'Productos';
const STATUSES = ['', 'active', 'inactive', 'out', 'low', 'seasonal'];

function parsePage(value) {
  const page = Number.parseInt(value, 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  const categoryId =
    typeof query.categoria === 'string' && /^\d+$/.test(query.categoria)
      ? query.categoria
      : '';
  const status = STATUSES.includes(query.estado) ? query.estado : '';

  return { search, categoryId, status };
}

function buildListUrl(filters, page = 1) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set('q', filters.search);
  }
  if (filters.categoryId) {
    params.set('categoria', filters.categoryId);
  }
  if (filters.status) {
    params.set('estado', filters.status);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  const queryString = params.toString();
  return queryString ? `/admin/productos?${queryString}` : '/admin/productos';
}

async function loadList(filters, page) {
  let data = await AdminCatalogService.listProducts({
    ...filters,
    page,
    perPage: PER_PAGE,
  });
  const totalPages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  let safePage = page;

  if (page > totalPages) {
    safePage = totalPages;
    data = await AdminCatalogService.listProducts({
      ...filters,
      page: safePage,
      perPage: PER_PAGE,
    });
  }

  const from = data.total === 0 ? 0 : (safePage - 1) * PER_PAGE + 1;
  const to = Math.min(safePage * PER_PAGE, data.total);

  return {
    products: data.products,
    categories: data.categories,
    total: data.total,
    page: safePage,
    totalPages,
    from,
    to,
    prevUrl:
      safePage > 1 ? buildListUrl(filters, safePage - 1) : null,
    nextUrl:
      safePage < totalPages ? buildListUrl(filters, safePage + 1) : null,
  };
}

function emptyValues() {
  return {
    sku: '',
    name: '',
    description: '',
    categoryId: '',
    basePrice: '',
    discountPercent: '0',
    stock: '0',
    minStock: '5',
    imageUrl: '',
    isSeasonal: false,
  };
}

function formValues(body) {
  return {
    sku: typeof body.sku === 'string' ? body.sku : '',
    name: typeof body.name === 'string' ? body.name : '',
    description: typeof body.description === 'string' ? body.description : '',
    categoryId: typeof body.categoryId === 'string' ? body.categoryId : '',
    basePrice: typeof body.basePrice === 'string' ? body.basePrice : '',
    discountPercent:
      typeof body.discountPercent === 'string' ? body.discountPercent : '0',
    stock: typeof body.stock === 'string' ? body.stock : '0',
    minStock: typeof body.minStock === 'string' ? body.minStock : '5',
    imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : '',
    isSeasonal:
      body.isSeasonal === true ||
      body.isSeasonal === 'true' ||
      body.isSeasonal === 'on',
  };
}

function valuesFromProduct(product) {
  return {
    sku: product.sku,
    name: product.name,
    description: product.description,
    categoryId: String(product.categoryId),
    basePrice: String(product.basePrice),
    discountPercent: String(product.discountPercent),
    stock: String(product.stock),
    minStock: String(product.minStock),
    imageUrl: product.imageUrl,
    isSeasonal: product.isSeasonal,
  };
}

function emptyForm() {
  return {
    open: false,
    mode: 'create',
    values: emptyValues(),
    errors: {},
    formError: null,
    editingProduct: null,
  };
}

function renderPage(res, { status = 200, list, filters, form }) {
  return res.status(status).render('admin/products', {
    title: TITLE,
    ...list,
    filters,
    form,
    emptyFilters: Boolean(
      filters.search || filters.categoryId || filters.status,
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
    editingProduct = null,
    status = 400,
  },
) {
  const filters = { search: '', categoryId: '', status: '' };
  const list = await loadList(filters, 1);

  return renderPage(res, {
    status,
    list,
    filters,
    form: {
      open: true,
      mode,
      values,
      errors,
      formError,
      editingProduct,
    },
  });
}

function serviceErrors(error) {
  if (error.code === 'DUPLICATE_SKU') {
    return { errors: { sku: error.message }, formError: null };
  }

  if (error.code === 'CATEGORY_INVALID') {
    return { errors: { categoryId: error.message }, formError: null };
  }

  return { errors: {}, formError: error.message };
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const page = parsePage(req.query.page);
    const list = await loadList(filters, page);
    const form = emptyForm();

    if (req.query.nuevo === '1') {
      form.open = true;
      if (list.categories.length > 0) {
        form.values.categoryId = String(list.categories[0].id);
      }
    } else if (req.query.editar) {
      try {
        const product = await AdminCatalogService.getProduct(req.query.editar);
        form.open = true;
        form.mode = 'edit';
        form.values = valuesFromProduct(product);
        form.editingProduct = product;
      } catch (error) {
        if (isAppError(error)) {
          req.flash('error', error.message);
          return res.redirect(buildListUrl(filters, page));
        }
        throw error;
      }
    }

    return renderPage(res, { list, filters, form });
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
    const product = await AdminCatalogService.createProduct({
      sku: req.body.sku,
      name: req.body.name,
      description: req.body.description,
      categoryId: req.body.categoryId,
      basePrice: req.body.basePrice,
      discountPercent: req.body.discountPercent,
      stock: req.body.stock,
      minStock: req.body.minStock,
      imageUrl: req.body.imageUrl,
      isSeasonal: req.body.isSeasonal,
    });
    req.flash('success', `Se creó el producto ${product.name}.`);
    return res.redirect('/admin/productos');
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
  let editingProduct;

  try {
    editingProduct = await AdminCatalogService.getProduct(req.params.id);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/admin/productos');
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
        editingProduct,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const product = await AdminCatalogService.updateProduct(
      editingProduct.id,
      {
        sku: req.body.sku,
        name: req.body.name,
        description: req.body.description,
        categoryId: req.body.categoryId,
        basePrice: req.body.basePrice,
        discountPercent: req.body.discountPercent,
        stock: req.body.stock,
        minStock: req.body.minStock,
        imageUrl: req.body.imageUrl,
        isSeasonal: req.body.isSeasonal,
      },
    );
    req.flash('success', `Se actualizó el producto ${product.name}.`);
    return res.redirect('/admin/productos');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderFormError(res, {
          mode: 'edit',
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          editingProduct,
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
  const redirectTo = safeReturnTo(req.body.redirectTo, '/admin/productos');

  try {
    const product = await AdminCatalogService.toggleProduct(req.params.id);
    req.flash(
      'success',
      product.isActive
        ? `El producto ${product.name} quedó visible en el catálogo.`
        : `El producto ${product.name} quedó oculto y no se puede comprar.`,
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
