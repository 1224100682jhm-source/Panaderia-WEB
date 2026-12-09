'use strict';

const printButton = document.querySelector('[data-print-ticket]');

if (printButton) {
  printButton.addEventListener('click', () => window.print());
}
