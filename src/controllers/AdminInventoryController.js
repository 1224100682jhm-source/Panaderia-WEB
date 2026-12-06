'use strict';

const InventoryService = require('../services/InventoryService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { isAppError } = require('../utils/errors');

const TITLE = 'Inventario de materias primas';
const STATUSES = ['', 'active', 'inactive', 'low', 'out'];
const PER_PAGE = 15;

function parsePage(value) {
  const page = Number.parseInt(value, 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  return {
    search,
    status: STATUSES.includes(query.estado) ? query.estado : '',
  };
}

function buildListUrl(filters, page = 1) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set('q', filters.search);
  }
  if (filters.status) {
    params.set('estado', filters.status);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  const queryString = params.toString();
  return queryString
    ? `/admin/inventario?${queryString}`
    : '/admin/inventario';
}

async function loadList(filters, page) {
  let data = await InventoryService.list({
    ...filters,
    page,
    perPage: PER_PAGE,
  });
  const totalPages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  let safePage = page;

  if (page > totalPages) {
    safePage = totalPages;
    data = await InventoryService.list({
      ...filters,
      page: safePage,
      perPage: PER_PAGE,
    });
  }

  const from = data.total === 0 ? 0 : (safePage - 1) * PER_PAGE + 1;
  const to = Math.min(safePage * PER_PAGE, data.total);

  return {
    ...data,
    page: safePage,
    totalPages,
    from,
    to,
    prevUrl: safePage > 1 ? buildListUrl(filters, safePage - 1) : null,
    nextUrl: safePage < totalPages ? buildListUrl(filters, safePage + 1) : null,
  };
}

function emptyIngredientsForm() {
  return {
    open: false,
    mode: 'create',
    values: { name: '', unit: '', quantity: '0', minQuantity: '0' },
    errors: {},
    formError: null,
    editingIngredient: null,
  };
}

function ingredientFormValues(body) {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    unit: typeof body.unit === 'string' ? body.unit : '',
    quantity: typeof body.quantity === 'string' ? body.quantity : '0',
    minQuantity:
      typeof body.minQuantity === 'string' ? body.minQuantity : '0',
  };
}

function valuesFromIngredient(ingredient) {
  return {
    name: ingredient.name,
    unit: ingredient.unit,
    quantity: String(ingredient.quantity),
    minQuantity: String(ingredient.minQuantity),
  };
}

function emptyMovementForm() {
  return {
    open: false,
    values: { ingredientId: '', type: 'entrada', quantity: '', reason: '' },
    errors: {},
    formError: null,
  };
}

function movementFormValues(body) {
  return {
    ingredientId:
      typeof body.ingredientId === 'string' ? body.ingredientId : '',
    type: typeof body.type === 'string' ? body.type : 'entrada',
    quantity: typeof body.quantity === 'string' ? body.quantity : '',
    reason: typeof body.reason === 'string' ? body.reason : '',
  };
}

function renderPage(
  res,
  {
    status = 200,
    list,
    filters,
    ingredientForm,
    movementForm,
    activeIngredients,
  },
) {
  return res.status(status).render('admin/inventory', {
    title: TITLE,
    ...list,
    filters,
    ingredientForm,
    movementForm,
    activeIngredients,
    emptyFilters: Boolean(filters.search || filters.status),
  });
}

async function baseContext(filters, page) {
  const [list, activeIngredients] = await Promise.all([
    loadList(filters, page),
    InventoryService.listActiveIngredients(),
  ]);

  return { list, activeIngredients };
}

async function renderError(
  res,
  {
    status = 400,
    mode = 'create',
    values,
    errors,
    formError = null,
    editingIngredient = null,
    movement = null,
  },
) {
  const filters = { search: '', status: '' };
  const { list, activeIngredients } = await baseContext(filters, 1);

  return renderPage(res, {
    status,
    list,
    filters,
    ingredientForm: movement
      ? emptyIngredientsForm()
      : {
          open: true,
          mode,
          values,
          errors,
          formError,
          editingIngredient,
        },
    movementForm: movement
      ? {
          open: true,
          values,
          errors,
          formError,
        }
      : emptyMovementForm(),
    activeIngredients,
  });
}

function serviceErrors(error) {
  if (error.code === 'DUPLICATE_INGREDIENT') {
    return { errors: { name: error.message }, formError: null };
  }

  if (error.code === 'INSUFFICIENT_INGREDIENT') {
    return { errors: { quantity: error.message }, formError: null };
  }

  return { errors: {}, formError: error.message };
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const page = parsePage(req.query.page);
    const { list, activeIngredients } = await baseContext(filters, page);
    const ingredientForm = emptyIngredientsForm();
    const movementForm = emptyMovementForm();

    if (req.query.nuevo === '1') {
      ingredientForm.open = true;
    } else if (req.query.editar) {
      try {
        const ingredient = await InventoryService.getIngredient(req.query.editar);
        ingredientForm.open = true;
        ingredientForm.mode = 'edit';
        ingredientForm.values = valuesFromIngredient(ingredient);
        ingredientForm.editingIngredient = ingredient;
      } catch (error) {
        if (isAppError(error)) {
          req.flash('error', error.message);
          return res.redirect(buildListUrl(filters, page));
        }
        throw error;
      }
    }

    if (req.query.movimiento) {
      movementForm.open = true;
      movementForm.values.ingredientId = String(req.query.movimiento);
      const target = activeIngredients.find(
        (ingredient) => String(ingredient.id) === String(req.query.movimiento),
      );
      if (target) {
        movementForm.values.type = 'entrada';
      }
    }

    return renderPage(res, {
      list,
      filters,
      ingredientForm,
      movementForm,
      activeIngredients,
    });
  } catch (error) {
    return next(error);
  }
}

async function storeIngredient(req, res, next) {
  const values = ingredientFormValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderError(res, {
        mode: 'create',
        values,
        errors,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const ingredient = await InventoryService.createIngredient({
      name: req.body.name,
      unit: req.body.unit,
      quantity: req.body.quantity,
      minQuantity: req.body.minQuantity,
      actorId: req.currentUser.id,
    });
    req.flash('success', `Se registró la materia prima ${ingredient.name}.`);
    return res.redirect('/admin/inventario');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderError(res, {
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

async function updateIngredient(req, res, next) {
  let editingIngredient;

  try {
    editingIngredient = await InventoryService.getIngredient(req.params.id);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/admin/inventario');
    }
    return next(error);
  }

  const values = ingredientFormValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderError(res, {
        mode: 'edit',
        values,
        errors,
        editingIngredient,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const ingredient = await InventoryService.updateIngredient(
      editingIngredient.id,
      {
        name: req.body.name,
        unit: req.body.unit,
        minQuantity: req.body.minQuantity,
      },
    );
    req.flash('success', `Se actualizó la materia prima ${ingredient.name}.`);
    return res.redirect('/admin/inventario');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderError(res, {
          mode: 'edit',
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          editingIngredient,
          status: error.status,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

async function toggleIngredient(req, res, next) {
  const redirectTo = safeReturnTo(req.body.redirectTo, '/admin/inventario');

  try {
    const ingredient = await InventoryService.toggleIngredient(req.params.id);
    req.flash(
      'success',
      ingredient.isActive
        ? `La materia prima ${ingredient.name} quedó activa.`
        : `La materia prima ${ingredient.name} quedó inactiva.`,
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

async function registerMovement(req, res, next) {
  const values = movementFormValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderError(res, {
        values,
        errors,
        movement: true,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const { ingredient, movement } = await InventoryService.registerMovement({
      ingredientId: req.body.ingredientId,
      type: req.body.type,
      quantity: req.body.quantity,
      reason: req.body.reason,
      actorId: req.currentUser.id,
    });
    req.flash(
      'success',
      `Se registró ${movement.typeLabel.toLowerCase()} de ${movement.quantity} ${ingredient.unit} en ${ingredient.name}. Existencia actual: ${ingredient.quantity} ${ingredient.unit}.`,
    );
    return res.redirect('/admin/inventario');
  } catch (error) {
    if (isAppError(error)) {
      const mapped = serviceErrors(error);

      try {
        return await renderError(res, {
          values,
          errors: mapped.errors,
          formError: mapped.formError,
          movement: true,
          status: error.status,
        });
      } catch (renderError) {
        return next(renderError);
      }
    }

    return next(error);
  }
}

module.exports = {
  index,
  storeIngredient,
  updateIngredient,
  toggleIngredient,
  registerMovement,
};
