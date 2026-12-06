'use strict';

// Las materias primas usan NUMERIC(12, 3): tres decimales y unidades libres.
function round3(value) {
  const number = Number(value);
  return Math.round((Number.isFinite(number) ? number : 0) * 1000) / 1000;
}

function formatQuantity(value) {
  const number = round3(value);
  return Number.isInteger(number)
    ? String(number)
    : number.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

module.exports = { round3, formatQuantity };
