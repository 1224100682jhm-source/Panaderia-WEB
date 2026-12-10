'use strict';

const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Role = require('../models/Role');
const { AppError } = require('../utils/errors');
const {
  collapseSpaces,
  normalizeEmail,
  normalizePhone,
} = require('../utils/normalize');
const { isStaffRole } = require('../utils/permissions');
const { toPublicUser } = require('../utils/user');

const BCRYPT_ROUNDS = 12;

function assertStaffRole(role) {
  if (!isStaffRole(role)) {
    throw new AppError(
      'ROLE_NOT_FOUND',
      'El rol seleccionado no es válido para cuentas del personal.',
      { status: 400 },
    );
  }
}

function emailTaken() {
  return new AppError(
    'EMAIL_TAKEN',
    'Ya existe una cuenta con ese correo electrónico.',
    { status: 409 },
  );
}

function userNotFound() {
  return new AppError(
    'USER_NOT_FOUND',
    'La cuenta del personal no existe.',
    { status: 404 },
  );
}

function assertValidId(id) {
  if (!/^\d+$/.test(String(id ?? ''))) {
    throw userNotFound();
  }
}

async function list({
  search = '',
  role = '',
  status = '',
  page = 1,
  perPage = 10,
} = {}) {
  const roles = await Role.listStaff();
  const validRole = roles.some((item) => item.slug === role) ? role : '';
  const { rows, total } = await User.listStaff({
    search,
    role: validRole,
    status,
    page,
    perPage,
  });

  return {
    users: rows.map(toPublicUser),
    roles,
    total,
  };
}

async function getById(id) {
  assertValidId(id);
  const user = await User.findByIdWithRole(id);

  if (!user || !isStaffRole(user.role_slug)) {
    throw userNotFound();
  }

  return toPublicUser(user);
}

async function create({ fullName, email, phone, password, role }) {
  assertStaffRole(role);
  const normalizedEmail = normalizeEmail(email);

  if (await User.emailExists(normalizedEmail)) {
    throw emailTaken();
  }

  const roleRow = await Role.findBySlug(role);

  if (!roleRow) {
    throw new AppError(
      'ROLE_NOT_FOUND',
      'El rol seleccionado no existe.',
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const user = await User.create({
      roleId: roleRow.id,
      fullName: collapseSpaces(fullName),
      email: normalizedEmail,
      phone: normalizePhone(phone),
      passwordHash,
    });

    return toPublicUser(user);
  } catch (error) {
    if (error.code === '23505') {
      throw emailTaken();
    }
    throw error;
  }
}

async function update({
  id,
  fullName,
  email,
  phone,
  role,
  password,
  actorId,
}) {
  assertValidId(id);
  const existing = await User.findByIdWithRole(id);

  if (!existing || !isStaffRole(existing.role_slug)) {
    throw userNotFound();
  }

  assertStaffRole(role);

  if (String(existing.id) === String(actorId) && existing.role_slug !== role) {
    throw new AppError(
      'SELF_ROLE',
      'No puedes cambiar tu propio rol.',
      { status: 409 },
    );
  }

  const normalizedEmail = normalizeEmail(email);

  if (await User.emailExists(normalizedEmail, id)) {
    throw emailTaken();
  }

  const roleRow = await Role.findBySlug(role);

  if (!roleRow) {
    throw new AppError(
      'ROLE_NOT_FOUND',
      'El rol seleccionado no existe.',
      { status: 400 },
    );
  }

  const passwordHash = password
    ? await bcrypt.hash(password, BCRYPT_ROUNDS)
    : null;

  try {
    const user = await User.update({
      id,
      roleId: roleRow.id,
      fullName: collapseSpaces(fullName),
      email: normalizedEmail,
      phone: normalizePhone(phone),
      passwordHash,
    });

    return toPublicUser(user);
  } catch (error) {
    if (error.code === '23505') {
      throw emailTaken();
    }
    throw error;
  }
}

async function updateOwnProfile({ id, fullName, phone }) {
  const existing = await User.findByIdWithRole(id);

  if (!existing || existing.role_slug !== 'cliente') {
    throw new AppError('PROFILE_NOT_FOUND', 'La cuenta no existe.', {
      status: 404,
    });
  }

  const user = await User.updateProfile({
    id,
    fullName: collapseSpaces(fullName),
    phone: normalizePhone(phone),
  });

  if (!user) {
    throw new AppError('PROFILE_NOT_FOUND', 'La cuenta no existe.', {
      status: 404,
    });
  }

  return toPublicUser(user);
}

async function toggle({ id, actorId }) {
  assertValidId(id);
  const existing = await User.findByIdWithRole(id);

  if (!existing || !isStaffRole(existing.role_slug)) {
    throw userNotFound();
  }

  const nextState = !existing.is_active;

  if (!nextState) {
    if (String(existing.id) === String(actorId)) {
      throw new AppError(
        'SELF_DEACTIVATE',
        'No puedes desactivar tu propia cuenta.',
        { status: 409 },
      );
    }

    if (
      existing.role_slug === 'administrador' &&
      (await User.countActiveAdmins()) <= 1
    ) {
      throw new AppError(
        'LAST_ADMIN',
        'Debe quedar al menos un administrador activo.',
        { status: 409 },
      );
    }
  }

  const user = await User.setActive(id, nextState);
  return toPublicUser(user);
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateOwnProfile,
  toggle,
};
