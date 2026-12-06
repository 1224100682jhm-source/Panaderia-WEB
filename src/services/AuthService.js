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
const { toPublicUser } = require('../utils/user');

const BCRYPT_ROUNDS = 12;
const INVALID_CREDENTIALS =
  'Correo o contraseña incorrectos.';

async function authenticate({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await User.findByEmail(normalizedEmail);

  if (!user) {
    throw new AppError('INVALID_CREDENTIALS', INVALID_CREDENTIALS, {
      status: 401,
    });
  }

  const passwordMatches = await bcrypt.compare(
    String(password ?? ''),
    user.password_hash,
  );

  if (!passwordMatches) {
    throw new AppError('INVALID_CREDENTIALS', INVALID_CREDENTIALS, {
      status: 401,
    });
  }

  if (!user.is_active) {
    throw new AppError('INACTIVE_USER', INVALID_CREDENTIALS, { status: 401 });
  }

  return toPublicUser(user);
}

async function register({ fullName, email, phone, password }) {
  const normalizedEmail = normalizeEmail(email);

  if (await User.emailExists(normalizedEmail)) {
    throw new AppError(
      'EMAIL_TAKEN',
      'Ya existe una cuenta con ese correo electrónico.',
      { status: 409 },
    );
  }

  const role = await Role.findBySlug('cliente');

  if (!role) {
    throw new AppError(
      'ROLE_NOT_FOUND',
      'No se encontró el rol de cliente configurado.',
      { status: 500 },
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const user = await User.create({
      roleId: role.id,
      fullName: collapseSpaces(fullName),
      email: normalizedEmail,
      phone: normalizePhone(phone),
      passwordHash,
    });

    return toPublicUser(user);
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError(
        'EMAIL_TAKEN',
        'Ya existe una cuenta con ese correo electrónico.',
        { status: 409 },
      );
    }
    throw error;
  }
}

module.exports = { authenticate, register };
