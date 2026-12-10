'use strict';

// Interacciones del checkout: alternar entrega a domicilio o recogida, cargar
// los horarios de la sucursal elegida y alternar el método de pago. Toda la
// validación definitiva ocurre en el servidor; esto solo mejora la experiencia.

function readBranches() {
  const node = document.getElementById('pickup-branches');

  if (!node) {
    return [];
  }

  try {
    return JSON.parse(node.textContent || '[]');
  } catch (error) {
    return [];
  }
}

function setupDeliveryToggle() {
  const toggles = document.querySelectorAll('[data-delivery-toggle]');

  if (!toggles.length) {
    return;
  }

  const home = document.getElementById('bloque-domicilio');
  const pickup = document.getElementById('bloque-recogida');

  const update = () => {
    const selected = document.querySelector(
      '[data-delivery-toggle]:checked',
    );
    const value = selected ? selected.value : 'domicilio';

    if (home) {
      home.classList.toggle('hidden', value === 'recogida');
    }
    if (pickup) {
      pickup.classList.toggle('hidden', value !== 'recogida');
    }
  };

  toggles.forEach((toggle) => toggle.addEventListener('change', update));
  update();
}

function setupPickup() {
  const branchSelect = document.querySelector('[data-branch-select]');
  const slotSelect = document.querySelector('[data-slot-select]');
  const pickupInfo = document.querySelector('[data-pickup-info]');
  const branches = readBranches();

  if (!branchSelect || !slotSelect || !branches.length) {
    return;
  }

  const renderSlots = () => {
    const branch = branches.find(
      (item) => String(item.id) === String(branchSelect.value),
    );
    const current = slotSelect.value;
    slotSelect.innerHTML = '';

    if (!branch) {
      return;
    }

    const name = pickupInfo
      ? pickupInfo.querySelector('[data-pickup-name]')
      : null;
    const address = pickupInfo
      ? pickupInfo.querySelector('[data-pickup-address]')
      : null;
    const phone = pickupInfo
      ? pickupInfo.querySelector('[data-pickup-phone]')
      : null;
    const schedule = pickupInfo
      ? pickupInfo.querySelector('[data-pickup-schedule]')
      : null;

    if (name) name.textContent = branch.name;
    if (address) address.textContent = branch.address;
    if (phone) {
      phone.textContent = branch.phone ? `Tel. ${branch.phone}` : '';
      phone.classList.toggle('hidden', !branch.phone);
    }
    if (schedule) schedule.textContent = branch.scheduleSummary;

    branch.slots.forEach((slot) => {
      const option = document.createElement('option');
      option.value = slot.value;
      option.textContent = slot.label;
      slotSelect.appendChild(option);
    });

    if (current && branch.slots.some((slot) => slot.value === current)) {
      slotSelect.value = current;
    }
  };

  branchSelect.addEventListener('change', renderSlots);
  renderSlots();
}

function setupPaymentToggle() {
  const toggles = document.querySelectorAll('[data-payment-toggle]');
  const reference = document.getElementById('referencia-wrap');

  if (!toggles.length || !reference) {
    return;
  }

  const update = () => {
    const selected = document.querySelector('[data-payment-toggle]:checked');
    const isTerminal = selected && selected.value === 'terminal';
    reference.classList.toggle('hidden', Boolean(isTerminal));
  };

  toggles.forEach((toggle) => toggle.addEventListener('change', update));
  update();
}

function setupSubmitGuard() {
  document.querySelectorAll('[data-checkout-form]').forEach((form) => {
    form.addEventListener('submit', () => {
      const button = form.querySelector('[data-submit-label]');

      if (!button) {
        return;
      }

      button.disabled = true;
      button.classList.add('opacity-70');
      button.textContent = 'Procesando…';
    });
  });
}

setupDeliveryToggle();
setupPickup();
setupPaymentToggle();
setupSubmitGuard();
