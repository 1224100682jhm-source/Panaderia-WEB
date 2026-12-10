'use strict';

const Branch = require('../models/Branch');
const { collectErrors, hasErrors } = require('../utils/validation');
const { isAppError } = require('../utils/errors');
const { AppError } = require('../utils/errors');

const DAYS = [
  ['monday', 'Lunes'],
  ['tuesday', 'Martes'],
  ['wednesday', 'Miércoles'],
  ['thursday', 'Jueves'],
  ['friday', 'Viernes'],
  ['saturday', 'Sábado'],
  ['sunday', 'Domingo'],
];

function emptyForm() {
  const schedule = {};
  DAYS.forEach(([key]) => {
    schedule[key] = { open: '', close: '' };
  });

  return {
    open: false,
    mode: 'create',
    values: { name: '', address: '', phone: '', isActive: true, schedule },
    errors: {},
    formError: null,
    editingBranch: null,
  };
}

function mapBranch(row) {
  return {
    id: Number(row.id),
    name: row.name,
    address: row.address,
    phone: row.phone || '',
    schedule: row.schedule || {},
    isActive: row.is_active === true,
  };
}

function formValues(body) {
  const schedule = {};
  DAYS.forEach(([key]) => {
    schedule[key] = {
      open: typeof body[`schedule_${key}_open`] === 'string' ? body[`schedule_${key}_open`] : '',
      close: typeof body[`schedule_${key}_close`] === 'string' ? body[`schedule_${key}_close`] : '',
    };
  });

  return {
    name: typeof body.name === 'string' ? body.name : '',
    address: typeof body.address === 'string' ? body.address : '',
    phone: typeof body.phone === 'string' ? body.phone : '',
    isActive: body.isActive === 'on' || body.isActive === 'true',
    schedule,
  };
}

function valuesFromBranch(branch) {
  const schedule = {};
  DAYS.forEach(([key]) => {
    const day = branch.schedule && branch.schedule[key];
    schedule[key] = {
      open: day && day.open ? day.open : '',
      close: day && day.close ? day.close : '',
    };
  });

  return {
    name: branch.name,
    address: branch.address,
    phone: branch.phone,
    isActive: branch.isActive,
    schedule,
  };
}

function scheduleErrors(values) {
  const errors = {};
  let hasOpenDay = false;
  DAYS.forEach(([key, label]) => {
    const open = values.schedule[key].open;
    const close = values.schedule[key].close;
    if (!open && !close) return;
    hasOpenDay = true;
    if (!open || !close) {
      errors[`schedule_${key}`] = `Completa la hora de apertura y cierre de ${label}.`;
    } else if (open >= close) {
      errors[`schedule_${key}`] = `El cierre de ${label} debe ser posterior a la apertura.`;
    }
  });
  if (!hasOpenDay) {
    errors.schedule = 'Configura al menos un día de atención.';
  }
  return errors;
}

async function renderPage(res, branches, form, status = 200) {
  return res.status(status).render('admin/branches', {
    title: 'Sucursales',
    branches,
    days: DAYS,
    form,
  });
}

async function index(req, res, next) {
  try {
    const rows = await Branch.listAdmin();
    const branches = rows.map(mapBranch);
    const form = emptyForm();

    if (req.query.nuevo === '1') {
      form.open = true;
    } else if (req.query.editar) {
      const branch = await Branch.findAdminById(req.query.editar);
      if (!branch) {
        req.flash('error', 'La sucursal solicitada no existe.');
        return res.redirect('/admin/sucursales');
      }
      const mapped = mapBranch(branch);
      form.open = true;
      form.mode = 'edit';
      form.values = valuesFromBranch(mapped);
      form.editingBranch = mapped;
    }

    return renderPage(res, branches, form);
  } catch (error) {
    return next(error);
  }
}

async function renderFormError(res, req, values, errors, mode, editingBranch = null, status = 400) {
  const rows = await Branch.listAdmin();
  return renderPage(res, rows.map(mapBranch), {
    open: true,
    mode,
    values,
    errors,
    formError: null,
    editingBranch,
  }, status);
}

async function store(req, res, next) {
  const values = formValues(req.body);
  const errors = collectErrors(req);
  Object.assign(errors, scheduleErrors(values));

  if (hasErrors(errors)) {
    try {
      return await renderFormError(res, req, values, errors, 'create');
    } catch (error) {
      return next(error);
    }
  }

  try {
    const branch = await Branch.create({
      name: values.name,
      address: values.address,
      phone: values.phone,
      schedule: values.schedule,
      isActive: values.isActive,
    });
    req.flash('success', `Se creó la sucursal ${branch.name}.`);
    return res.redirect('/admin/sucursales');
  } catch (error) {
    if (error.code === '23505') {
      try {
        return await renderFormError(res, req, values, { name: 'Ya existe una sucursal con ese nombre.' }, 'create');
      } catch (renderError) {
        return next(renderError);
      }
    }
    return next(error);
  }
}

async function update(req, res, next) {
  const existing = await Branch.findAdminById(req.params.id);
  if (!existing) {
    req.flash('error', 'La sucursal solicitada no existe.');
    return res.redirect('/admin/sucursales');
  }

  const branch = mapBranch(existing);
  const values = formValues(req.body);
  values.isActive = branch.isActive;
  const errors = collectErrors(req);
  Object.assign(errors, scheduleErrors(values));

  if (hasErrors(errors)) {
    try {
      return await renderFormError(res, req, values, errors, 'edit', branch);
    } catch (error) {
      return next(error);
    }
  }

  try {
    await Branch.update(req.params.id, {
      name: values.name,
      address: values.address,
      phone: values.phone,
      schedule: values.schedule,
      isActive: values.isActive,
    });
    req.flash('success', `Se actualizó la sucursal ${values.name}.`);
    return res.redirect('/admin/sucursales');
  } catch (error) {
    if (error.code === '23505') {
      try {
        return await renderFormError(res, req, values, { name: 'Ya existe una sucursal con ese nombre.' }, 'edit', branch);
      } catch (renderError) {
        return next(renderError);
      }
    }
    return next(error);
  }
}

async function toggle(req, res, next) {
  try {
    const branch = await Branch.toggle(req.params.id);
    if (!branch) {
      req.flash('error', 'La sucursal solicitada no existe.');
    } else {
      req.flash('success', branch.is_active ? `La sucursal ${branch.name} quedó activa.` : `La sucursal ${branch.name} quedó inactiva.`);
    }
  } catch (error) {
    return next(error);
  }
  return res.redirect('/admin/sucursales');
}

async function remove(req, res, next) {
  try {
    const branch = await Branch.remove(req.params.id);
    if (!branch) {
      req.flash('error', 'La sucursal solicitada no existe.');
    } else {
      req.flash('success', `Se eliminó la sucursal ${branch.name}.`);
    }
  } catch (error) {
    if (error.code === '23503') {
      req.flash('error', 'No se puede eliminar una sucursal asociada a pedidos. Puedes desactivarla.');
    } else {
      return next(error);
    }
  }
  return res.redirect('/admin/sucursales');
}

module.exports = { index, store, update, toggle, remove };
