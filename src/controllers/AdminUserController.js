'use strict';

const UserService = require('../services/UserService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { safeReturnTo } = require('../utils/normalize');
const { isAppError } = require('../utils/errors');
const { STAFF_ROLE_SLUGS } = require('../utils/permissions');

const PER_PAGE = 10;
const TITLE = 'Usuarios y roles';

function parsePage(value) {
  const page = Number.parseInt(value, 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';
  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  const role =
    typeof query.role === 'string' && STAFF_ROLE_SLUGS.includes(query.role)
      ? query.role
      : '';
  const status =
    query.status === 'active' || query.status === 'inactive'
      ? query.status
      : '';

  return { search, role, status };
}

function buildListUrl(filters, page = 1) {
  const params = new URLSearchParams();

  if (filters.search) {
    params.set('q', filters.search);
  }
  if (filters.role) {
    params.set('role', filters.role);
  }
  if (filters.status) {
    params.set('status', filters.status);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  const queryString = params.toString();
  return queryString ? `/admin/personal?${queryString}` : '/admin/personal';
}

async function loadList(filters, page) {
  let data = await UserService.list({
    ...filters,
    page,
    perPage: PER_PAGE,
  });

  const totalPages = Math.max(1, Math.ceil(data.total / PER_PAGE));
  let safePage = page;

  if (page > totalPages) {
    safePage = totalPages;
    data = await UserService.list({
      ...filters,
      page: safePage,
      perPage: PER_PAGE,
    });
  }

  const from = data.total === 0 ? 0 : (safePage - 1) * PER_PAGE + 1;
  const to = Math.min(safePage * PER_PAGE, data.total);

  return {
    users: data.users,
    roles: data.roles,
    total: data.total,
    page: safePage,
    totalPages,
    perPage: PER_PAGE,
    from,
    to,
    prevUrl:
      safePage > 1 ? buildListUrl(filters, safePage - 1) : null,
    nextUrl:
      safePage < totalPages ? buildListUrl(filters, safePage + 1) : null,
    pageUrl: (targetPage) => buildListUrl(filters, targetPage),
  };
}

function formValues(body) {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    email: typeof body.email === 'string' ? body.email : '',
    phone: typeof body.phone === 'string' ? body.phone : '',
    role: typeof body.role === 'string' ? body.role : 'empleado',
  };
}

function valuesFromUser(user) {
  return {
    name: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

function emptyForm() {
  return {
    open: false,
    mode: 'create',
    values: { name: '', email: '', phone: '', role: 'empleado' },
    errors: {},
    formError: null,
    editingUser: null,
  };
}

function renderPage(res, { status = 200, list, filters, form }) {
  return res.status(status).render('admin/personal', {
    title: TITLE,
    ...list,
    filters,
    form,
    emptyFilters: Boolean(filters.search || filters.role || filters.status),
  });
}

async function renderFormError(
  req,
  res,
  { mode, values, errors, formError = null, editingUser = null, status = 400 },
) {
  const filters = { search: '', role: '', status: '' };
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
      editingUser,
    },
  });
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const page = parsePage(req.query.page);
    const list = await loadList(filters, page);
    const form = emptyForm();

    if (req.query.nuevo === '1') {
      form.open = true;
    } else if (req.query.editar) {
      try {
        const user = await UserService.getById(req.query.editar);
        form.open = true;
        form.mode = 'edit';
        form.values = valuesFromUser(user);
        form.editingUser = user;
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
      return await renderFormError(req, res, {
        mode: 'create',
        values,
        errors,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const user = await UserService.create({
      fullName: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      password: req.body.password,
      role: req.body.role,
    });

    req.flash('success', `Se creó la cuenta de ${user.fullName}.`);
    return res.redirect('/admin/personal');
  } catch (error) {
    if (isAppError(error)) {
      const emailError =
        error.code === 'EMAIL_TAKEN' ? { email: error.message } : {};

      try {
        return await renderFormError(req, res, {
          mode: 'create',
          values,
          errors: emailError,
          formError: error.code === 'EMAIL_TAKEN' ? null : error.message,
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
  let editingUser;

  try {
    editingUser = await UserService.getById(req.params.id);
  } catch (error) {
    if (isAppError(error)) {
      req.flash('error', error.message);
      return res.redirect('/admin/personal');
    }
    return next(error);
  }

  const values = formValues(req.body);
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    try {
      return await renderFormError(req, res, {
        mode: 'edit',
        values,
        errors,
        editingUser,
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    const user = await UserService.update({
      id: editingUser.id,
      fullName: req.body.name,
      email: req.body.email,
      phone: req.body.phone,
      role: req.body.role,
      password: req.body.password,
      actorId: req.currentUser.id,
    });

    req.flash('success', `Se actualizó la cuenta de ${user.fullName}.`);
    return res.redirect('/admin/personal');
  } catch (error) {
    if (isAppError(error)) {
      const emailError =
        error.code === 'EMAIL_TAKEN' ? { email: error.message } : {};

      try {
        return await renderFormError(req, res, {
          mode: 'edit',
          values,
          errors: emailError,
          formError: error.code === 'EMAIL_TAKEN' ? null : error.message,
          editingUser,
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
  const redirectTo = safeReturnTo(req.body.redirectTo, '/admin/personal');

  try {
    const user = await UserService.toggle({
      id: req.params.id,
      actorId: req.currentUser.id,
    });

    req.flash(
      'success',
      user.isActive
        ? `La cuenta de ${user.fullName} quedó activa.`
        : `La cuenta de ${user.fullName} quedó desactivada.`,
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
