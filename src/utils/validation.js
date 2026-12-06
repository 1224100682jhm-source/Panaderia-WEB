'use strict';

const { validationResult } = require('express-validator');

function collectErrors(req) {
  const result = validationResult(req);

  if (result.isEmpty()) {
    return {};
  }

  const errors = {};

  for (const error of result.array()) {
    const field = error.path || error.param;
    if (field && !errors[field]) {
      errors[field] = error.msg;
    }
  }

  return errors;
}

function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

module.exports = { collectErrors, hasErrors };
