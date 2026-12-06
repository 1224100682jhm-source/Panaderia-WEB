'use strict';

const AdminCatalogService = require('../services/AdminCatalogService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { isAppError } = require('../utils/errors');

const TITLE = 'Categorías';

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  return {
    search,
    status:
      query.estado === 'active' || query.estado === 'inactive'
        ? query.estado
        : '',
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

  const queryString = params.toString();
  return queryString ? `/admin/categorias?${queryString}` : '/admin/categorias';
}

function formValues(body) {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    description: typeof body.description === 'string' ? body.description : '',
  };
}

function valuesFromCategory(category) {
  return {
    name: category.name,
    description: category.description,
  };
}

function emptyForm() {
  return {
    open: false,
    mode: 'create',
    values: { name: '', description: '' },
    errors: {},
    formError: null,
    editingCategory: null,
  };
}

function renderPage(res, { status = 200, categories, filters, form }) {
  return res.status(status).render('admin/categories', {
    title: TITLE,
    categories,
    filters,
    form,
    emptyFilters: Boolean(filters.search || filters.status),
  });
}

async function renderFormError(
  res,
  {
    mode,
    values,
    errors,
    formError = null,
    editingCategory = null,
    status = 400,
  },
) {
  const filters = { search: '', status: '' };
  const categories = await AdminCatalogService.listCategories(filters);

  return renderPage(res, {
    status,
    categories,
    filters,
    form: {
      open: true,
      mode,
      values,
      errors,
      formError,
      editingCategory,
    },
  });
}

function serviceErrors(error) {
  if (error.code === 'DUPLICATE_CATEGORY') {
    return { errors: { name: error.message }, formError: null };
  }

  return { errors: {}, formError: error.message };
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const categories = await AdminCatalogService.listCategories(filters);
    const form = emptyForm();

    if (req.query.nuevo === '1') {
      form.open = true;
    } else if (req.query.editar) {
      try {
        const category = await AdminCatalogService.getCategory(req.query.editar);
        form.open = true;
        form.mode = 'edit';
        form.values = valuesFromCategory(category);
        form.editingCategory = category;
      } catch (error) {
        if (isAppError(error)) {
          req.flash('error', error.message);
          return res.redirect(buildListUrl(filters));
        }
        throw error;
      }
    }

    return renderPage(res, { categories, filters, form });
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
    const category = await AdminCatalogService.createCategory({
      name: req.body.name,
      description: req.body.description,
    });
    req.flash('success', `Se creó la categoría ${category.name}.`);
    return res.redirect('/admin/categorias');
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
  let editingCategory;

  try {
    editingCategory = await AdminCatalogService.getCategory(req.params.id);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/admin/categorias');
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
        editingCategory,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const category = await AdminCatalogService.updateCategory(
      editingCategory.id,
      {
        name: req.body.name,
        description: req.body.description,
      },
    );
    req.flash('success', `Se actualizó la categoría ${category.name}.`);
    return res.redirect('/admin/categorias');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderFormError(res, {
          mode: 'edit',
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          editingCategory,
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
  const redirectTo = safeReturnTo(req.body.redirectTo, '/admin/categorias');

  try {
    const category = await AdminCatalogService.toggleCategory(req.params.id);
    req.flash(
      'success',
      category.isActive
        ? `La categoría ${category.name} quedó activa y sus productos vuelven al catálogo.`
        : `La categoría ${category.name} quedó inactiva y sus productos dejan de mostrarse.`,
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
