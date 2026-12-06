'use strict';

document.querySelectorAll('[data-toggle-password]').forEach((button) => {
  button.addEventListener('click', () => {
    const input = document.getElementById(button.getAttribute('data-toggle-password'));

    if (!input) {
      return;
    }

    const showing = input.type === 'password';
    input.type = showing ? 'text' : 'password';
    button.textContent = showing ? 'Ocultar' : 'Mostrar';
    button.setAttribute('aria-pressed', String(showing));
  });
});

document.querySelectorAll('form[data-auth-form]').forEach((form) => {
  form.addEventListener('submit', () => {
    const button = form.querySelector('[data-submit-button]');
    const label = form.querySelector('[data-submit-label]');
    const loading = form.querySelector('[data-submit-loading]');

    if (!button) {
      return;
    }

    button.disabled = true;
    button.classList.add('opacity-70');
    if (label) {
      label.classList.add('hidden');
    }
    if (loading) {
      loading.classList.remove('hidden');
    }
  });
});
