'use strict';

// Navegación compartida del encabezado público y del panel administrativo.
// No depende de Tailwind ni de librerías externas: solo alterna estados
// accesibles y evita que el menú quede abierto al hacer clic fuera o con Escape.
(function () {
  const focusableSelector = 'a[href], button:not([disabled])';

  function focusFirst(panel) {
    if (!panel) {
      return;
    }

    const target = panel.querySelector(focusableSelector);
    if (target) {
      target.focus();
    }
  }

  // ---------------------------------------------------------------------------
  // Menú móvil del encabezado público
  // ---------------------------------------------------------------------------
  const navToggle = document.querySelector('[data-nav-toggle]');
  const navPanel = document.getElementById('site-mobile-menu');
  let navOpen = false;

  function setNavOpen(open) {
    if (!navToggle || !navPanel) {
      return;
    }

    navOpen = Boolean(open);
    navToggle.setAttribute('aria-expanded', String(navOpen));
    navPanel.classList.toggle('hidden', !navOpen);

    if (navOpen) {
      focusFirst(navPanel);
    }
  }

  if (navToggle && navPanel) {
    navToggle.addEventListener('click', () => {
      setNavOpen(!navOpen);
    });

    navPanel.addEventListener('click', (event) => {
      if (event.target.closest('a')) {
        setNavOpen(false);
      }
    });

    document.addEventListener('click', (event) => {
      if (
        navOpen &&
        !navPanel.contains(event.target) &&
        !navToggle.contains(event.target)
      ) {
        setNavOpen(false);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Menú desplegable de la cuenta del cliente
  // ---------------------------------------------------------------------------
  const userMenus = Array.from(document.querySelectorAll('[data-user-menu]'));

  function closeUserMenus(except) {
    userMenus.forEach((menu) => {
      if (menu === except) {
        return;
      }

      const button = menu.querySelector('[data-user-menu-toggle]');
      const panel = menu.querySelector('[data-user-menu-panel]');

      if (button && panel) {
        button.setAttribute('aria-expanded', 'false');
        panel.classList.add('hidden');
      }
    });
  }

  userMenus.forEach((menu) => {
    const button = menu.querySelector('[data-user-menu-toggle]');
    const panel = menu.querySelector('[data-user-menu-panel]');

    if (!button || !panel) {
      return;
    }

    button.addEventListener('click', () => {
      const isOpen = button.getAttribute('aria-expanded') === 'true';
      closeUserMenus(menu);
      button.setAttribute('aria-expanded', String(!isOpen));
      panel.classList.toggle('hidden', isOpen);

      if (!isOpen) {
        focusFirst(panel);
      }
    });

    panel.addEventListener('click', (event) => {
      if (event.target.closest('a')) {
        button.setAttribute('aria-expanded', 'false');
        panel.classList.add('hidden');
      }
    });
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('[data-user-menu]')) {
      closeUserMenus();
    }
  });

  // ---------------------------------------------------------------------------
  // Menú lateral móvil del panel administrativo
  // ---------------------------------------------------------------------------
  const sidebarToggle = document.querySelector('[data-sidebar-toggle]');
  const sidebarPanel = document.querySelector('[data-sidebar-panel]');
  let sidebarOpen = false;

  function setSidebarOpen(open) {
    if (!sidebarToggle || !sidebarPanel) {
      return;
    }

    sidebarOpen = Boolean(open);
    sidebarToggle.setAttribute('aria-expanded', String(sidebarOpen));
    sidebarPanel.classList.toggle('hidden', !sidebarOpen);
    document.body.classList.toggle('nav-lock', sidebarOpen);

    if (sidebarOpen) {
      focusFirst(sidebarPanel);
    }
  }

  if (sidebarToggle && sidebarPanel) {
    sidebarToggle.addEventListener('click', () => {
      setSidebarOpen(!sidebarOpen);
    });

    sidebarPanel.querySelectorAll('[data-sidebar-close], [data-sidebar-overlay]').forEach((element) => {
      element.addEventListener('click', () => {
        setSidebarOpen(false);
        sidebarToggle.focus();
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Escape cierra cualquier capa abierta y devuelve el foco al control.
  // ---------------------------------------------------------------------------
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return;
    }

    if (navOpen) {
      setNavOpen(false);
      if (navToggle) {
        navToggle.focus();
      }
      return;
    }

    const openMenu = userMenus.find((menu) => {
      const button = menu.querySelector('[data-user-menu-toggle]');
      return button && button.getAttribute('aria-expanded') === 'true';
    });

    if (openMenu) {
      const button = openMenu.querySelector('[data-user-menu-toggle]');
      closeUserMenus();
      if (button) {
        button.focus();
      }
      return;
    }

    if (sidebarOpen) {
      setSidebarOpen(false);
      if (sidebarToggle) {
        sidebarToggle.focus();
      }
    }
  });

  // Si se amplía la ventana, las capas móviles dejan de ser necesarias.
  const desktopQuery = window.matchMedia('(min-width: 1024px)');
  const closeMobileLayers = (event) => {
    if (!event.matches) {
      return;
    }

    setNavOpen(false);
    setSidebarOpen(false);
  };

  if (typeof desktopQuery.addEventListener === 'function') {
    desktopQuery.addEventListener('change', closeMobileLayers);
  } else if (typeof desktopQuery.addListener === 'function') {
    desktopQuery.addListener(closeMobileLayers);
  }
})();
