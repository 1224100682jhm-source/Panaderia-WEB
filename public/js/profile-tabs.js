'use strict';

(function () {
  const tabs = Array.from(document.querySelectorAll('[data-profile-tab]'));

  if (!tabs.length) {
    return;
  }

  const panels = tabs
    .map((tab) => document.getElementById(tab.getAttribute('aria-controls')))
    .filter(Boolean);

  function activateTab(tab, { focus = false, updateHash = false } = {}) {
    const activePanelId = tab.getAttribute('aria-controls');

    tabs.forEach((candidate) => {
      const active = candidate === tab;
      candidate.setAttribute('aria-selected', String(active));
      candidate.tabIndex = active ? 0 : -1;
      candidate.classList.toggle('border-amber-600', active);
      candidate.classList.toggle('bg-amber-100', active);
      candidate.classList.toggle('text-amber-900', active);
      candidate.classList.toggle('border-yellow-300', !active);
      candidate.classList.toggle('bg-white', !active);
      candidate.classList.toggle('text-amber-800', !active);
    });

    panels.forEach((panel) => {
      panel.hidden = panel.id !== activePanelId;
    });

    if (updateHash) {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#${activePanelId}`,
      );
    }

    if (focus) {
      tab.focus();
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => {
      activateTab(tab, { updateHash: true });
    });

    tab.addEventListener('keydown', (event) => {
      let nextIndex = index;

      if (event.key === 'ArrowRight') {
        nextIndex = (index + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (index - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = tabs.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      activateTab(tabs[nextIndex], { focus: true, updateHash: true });
    });
  });

  const requestedPanelId = window.location.hash.slice(1);
  const initialTab =
    tabs.find((tab) => tab.getAttribute('aria-controls') === requestedPanelId) ||
    tabs[0];

  activateTab(initialTab);
})();
