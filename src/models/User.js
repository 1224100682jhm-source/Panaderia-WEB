'use strict';

const { query } = require('../config/db');
const { STAFF_ROLE_SLUGS } = require('../utils/permissions');

const PUBLIC_COLUMNS = `
  u.id,
  u.full_name,
  u.email,
  u.phone,
  u.is_active,
  u.created_at,
  u.updated_at,
  r.slug AS role_slug,
  r.name AS role_name
`;

async function findByEmail(email) {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}, u.password_hash
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE lower(u.email) = lower($1)
      LIMIT 1`,
    [email],
  );

  return rows[0] || null;
}

async function findByIdWithRole(id) {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

async function emailExists(email, excludeId = null) {
  const { rowCount } = await query(
    `SELECT 1
       FROM users
      WHERE lower(email) = lower($1)
        AND ($2::bigint IS NULL OR id <> $2::bigint)
      LIMIT 1`,
    [email, excludeId],
  );

  return rowCount > 0;
}

async function listStaff({
  search = '',
  role = '',
  status = '',
  page = 1,
  perPage = 10,
} = {}) {
  const values = [STAFF_ROLE_SLUGS];
  const conditions = ['r.slug = ANY($1::text[])'];

  if (search) {
    values.push(`%${search}%`);
    const index = values.length;
    conditions.push(
      `(u.full_name ILIKE $${index} OR u.email ILIKE $${index} OR u.phone ILIKE $${index})`,
    );
  }

  if (role && STAFF_ROLE_SLUGS.includes(role)) {
    values.push(role);
    conditions.push(`r.slug = $${values.length}`);
  }

  if (status === 'active') {
    conditions.push('u.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('u.is_active = false');
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const count = await query(
    `SELECT count(*)::int AS total
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ${where}`,
    values,
  );

  const offset = (page - 1) * perPage;
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ${where}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    [...values, perPage, offset],
  );

  return { rows, total: count.rows[0].total };
}

async function create({
  roleId,
  fullName,
  email,
  phone,
  passwordHash,
  isActive = true,
}) {
  const { rows } = await query(
    `INSERT INTO users (role_id, full_name, email, phone, password_hash, is_active)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [roleId, fullName, email, phone, passwordHash, isActive],
  );

  return findByIdWithRole(rows[0].id);
}

async function update({
  id,
  roleId,
  fullName,
  email,
  phone,
  passwordHash = null,
}) {
  await query(
    `UPDATE users
        SET role_id = $2,
            full_name = $3,
            email = $4,
            phone = $5,
            password_hash = COALESCE($6, password_hash)
      WHERE id = $1`,
    [id, roleId, fullName, email, phone, passwordHash],
  );

  return findByIdWithRole(id);
}

async function updateProfile({ id, fullName, phone }) {
  await query(
    `UPDATE users
        SET full_name = $2,
            phone = $3
      WHERE id = $1`,
    [id, fullName, phone],
  );

  return findByIdWithRole(id);
}

async function setActive(id, isActive) {
  await query('UPDATE users SET is_active = $2 WHERE id = $1', [id, isActive]);
  return findByIdWithRole(id);
}

async function countActiveAdmins() {
  const { rows } = await query(
    `SELECT count(*)::int AS total
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE r.slug = 'administrador'
        AND u.is_active = true`,
  );

  return rows[0].total;
}

async function listActiveCouriers() {
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE r.slug = 'repartidor'
        AND u.is_active = true
      ORDER BY u.full_name ASC`,
  );

  return rows;
}

async function findActiveCourierById(id) {
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email
       FROM users u
       JOIN roles r ON r.id = u.role_id
      WHERE u.id = $1
        AND r.slug = 'repartidor'
        AND u.is_active = true
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

module.exports = {
  findByEmail,
  findByIdWithRole,
  emailExists,
  listStaff,
  create,
  update,
  updateProfile,
  setActive,
  countActiveAdmins,
  listActiveCouriers,
  findActiveCourierById,
};
