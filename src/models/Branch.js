'use strict';

const { query } = require('../config/db');

function runner(client) {
  return client || { query };
}

async function listActive({ client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active
       FROM branches
      WHERE is_active = true
      ORDER BY name ASC`,
  );

  return rows;
}

async function findById(id, { client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active
       FROM branches
      WHERE id = $1
      LIMIT 1`,
    [id],
  );

  return rows[0] || null;
}

async function listAdmin({ client = null } = {}) {
  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active, created_at, updated_at
       FROM branches
      ORDER BY name ASC`,
  );

  return rows;
}

async function findAdminById(id, { client = null } = {}) {
  const numericId = Number.parseInt(id, 10);
  if (!Number.isInteger(numericId) || numericId < 1) return null;

  const { rows } = await runner(client).query(
    `SELECT id, name, address, phone, schedule, is_active, created_at, updated_at
       FROM branches
      WHERE id = $1
      LIMIT 1`,
    [numericId],
  );

  return rows[0] || null;
}

async function create({ name, address, phone, schedule, isActive = true }, { client = null } = {}) {
  const { rows } = await runner(client).query(
    `INSERT INTO branches (name, address, phone, schedule, is_active)
     VALUES ($1, $2, $3, $4::jsonb, $5)
     RETURNING id, name, address, phone, schedule, is_active, created_at, updated_at`,
    [name, address, phone || null, JSON.stringify(schedule), isActive],
  );

  return rows[0];
}

async function update(id, { name, address, phone, schedule, isActive }, { client = null } = {}) {
  const numericId = Number.parseInt(id, 10);
  const { rows } = await runner(client).query(
    `UPDATE branches
        SET name = $1,
            address = $2,
            phone = $3,
            schedule = $4::jsonb,
            is_active = $5,
            updated_at = now()
      WHERE id = $6
      RETURNING id, name, address, phone, schedule, is_active, created_at, updated_at`,
    [name, address, phone || null, JSON.stringify(schedule), isActive, numericId],
  );

  return rows[0] || null;
}

async function toggle(id, { client = null } = {}) {
  const numericId = Number.parseInt(id, 10);
  const { rows } = await runner(client).query(
    `UPDATE branches
        SET is_active = NOT is_active,
            updated_at = now()
      WHERE id = $1
      RETURNING id, name, address, phone, schedule, is_active, created_at, updated_at`,
    [numericId],
  );

  return rows[0] || null;
}

async function remove(id, { client = null } = {}) {
  const numericId = Number.parseInt(id, 10);
  const { rows } = await runner(client).query(
    `DELETE FROM branches
      WHERE id = $1
      RETURNING id, name`,
    [numericId],
  );

  return rows[0] || null;
}

module.exports = {
  listActive,
  findById,
  listAdmin,
  findAdminById,
  create,
  update,
  toggle,
  remove,
};
