'use strict';

const script = document.currentScript;
const csrfToken = script && script.dataset.csrfToken;

if (csrfToken) {
  document.querySelectorAll('form[method="post" i]').forEach((form) => {
    if (form.elements.namedItem('_csrf')) {
      return;
    }

    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = '_csrf';
    input.value = csrfToken;
    form.append(input);
  });
}
