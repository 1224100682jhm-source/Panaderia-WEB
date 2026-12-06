'use strict';

const LOCALE = 'es-MX';
const CURRENCY = 'MXN';

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function round2(value) {
  return Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
}

const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatMoney(value) {
  return currencyFormatter.format(round2(value));
}

function formatPercent(value) {
  const number = round2(value);
  return `${Number.isInteger(number) ? number : number.toFixed(2)}%`;
}

module.exports = {
  LOCALE,
  CURRENCY,
  toNumber,
  round2,
  formatMoney,
  formatPercent,
};
