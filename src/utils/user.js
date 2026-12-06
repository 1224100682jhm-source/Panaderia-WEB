'use strict';

function toPublicUser(row) {
  if (!row) {
    return null;
  }

  return {
    id: String(row.id),
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role_slug,
    roleName: row.role_name,
    isActive: Boolean(row.is_active),
  };
}

module.exports = { toPublicUser };
