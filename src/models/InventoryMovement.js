'use strict';

const { query } = require('../config/db');

async function listRecent({ limit = 10, ingredientId = null } = {}) {
  const values = [];
  const conditions = [];

  if (ingredientId) {
    values.push(ingredientId);
    conditions.push(`m.ingredient_id = $${values.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit);

  const { rows } = await query(
    `SELECT m.id,
            m.ingredient_id,
            m.movement_type,
            m.quantity,
            m.previous_quantity,
            m.resulting_quantity,
            m.reason,
            m.created_at,
            i.name AS ingredient_name,
            i.unit AS ingredient_unit,
            u.full_name AS created_by_name
       FROM inventory_movements m
       JOIN ingredients i ON i.id = m.ingredient_id
       LEFT JOIN users u ON u.id = m.created_by
       ${where}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT $${values.length}`,
    values,
  );

  return rows;
}

async function create(
  client,
  {
    ingredientId,
    movementType,
    quantity,
    previousQuantity,
    resultingQuantity,
    reason = null,
    createdBy = null,
  },
) {
  const { rows } = await client.query(
    `INSERT INTO inventory_movements
       (ingredient_id, movement_type, quantity, previous_quantity,
        resulting_quantity, reason, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      ingredientId,
      movementType,
      quantity,
      previousQuantity,
      resultingQuantity,
      reason || null,
      createdBy,
    ],
  );

  return rows[0];
}

module.exports = { listRecent, create };
