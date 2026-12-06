'use strict';

const OrderService = require('../services/OrderService');
const { collectErrors, hasErrors } = require('../utils/validation');
const { isAppError } = require('../utils/errors');
const {
  ORDER_STATUSES,
  ACTIVE_STATUSES,
  STATUS_LABELS,
} = require('../utils/orderStatus');

const PER_PAGE = 15;
const TITLE = 'Pedidos';

function parsePage(value) {
  const page = Number.parseInt(value, 10);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function parseFilters(query) {
  let search = typeof query.q === 'string' ? query.q.trim() : '';

  if (search.length > 100) {
    search = search.slice(0, 100);
  }

  return {
    status: ORDER_STATUSES.includes(query.estado) ? query.estado : '',
    deliveryType:
      query.entrega === 'domicilio' || query.entrega === 'recogida'
        ? query.entrega
        : '',
    search,
  };
}

function buildListUrl(filters, { status, page = 1 } = {}) {
  const params = new URLSearchParams();
  const effectiveStatus =
    status !== undefined ? status : filters.status;

  if (effectiveStatus) {
    params.set('estado', effectiveStatus);
  }
  if (filters.search) {
    params.set('q', filters.search);
  }
  if (filters.deliveryType) {
    params.set('entrega', filters.deliveryType);
  }
  if (page > 1) {
    params.set('page', String(page));
  }

  const queryString = params.toString();
  return queryString ? `/admin/pedidos?${queryString}` : '/admin/pedidos';
}

function buildTabs(filters, counts) {
  const activeCount = ACTIVE_STATUSES.reduce(
    (total, status) => total + (counts[status] || 0),
    0,
  );
  const tabs = [
    {
      label: 'Requieren atención',
      status: '',
      count: activeCount,
      active: filters.status === '',
      url: buildListUrl(filters, { status: '' }),
    },
  ];

  for (const status of ORDER_STATUSES) {
    tabs.push({
      label: STATUS_LABELS[status],
      status,
      count: counts[status] || 0,
      active: filters.status === status,
      url: buildListUrl(filters, { status }),
    });
  }

  return tabs;
}

function detailUrl(folio) {
  return `/admin/pedidos/${encodeURIComponent(folio)}`;
}

async function index(req, res, next) {
  try {
    const filters = parseFilters(req.query);
    const page = parsePage(req.query.page);
    const data = await OrderService.listOrders({
      viewer: req.currentUser,
      filters,
      page,
      perPage: PER_PAGE,
    });

    return res.render('admin/orders', {
      title: TITLE,
      ...data,
      filters,
      tabs: buildTabs(filters, data.counts),
      hasFilters: Boolean(
        filters.status || filters.deliveryType || filters.search,
      ),
      prevUrl:
        data.page > 1
          ? buildListUrl(filters, {
              status: filters.status,
              page: data.page - 1,
            })
          : null,
      nextUrl:
        data.page < data.totalPages
          ? buildListUrl(filters, {
              status: filters.status,
              page: data.page + 1,
            })
          : null,
      isRepartidor: req.currentUser.role === 'repartidor',
    });
  } catch (error) {
    return next(error);
  }
}

async function show(req, res, next) {
  try {
    const detail = await OrderService.getDetail(
      req.params.folio,
      req.currentUser,
    );

    if (!detail) {
      return res.status(404).render('errors/404', {
        title: 'Pedido no encontrado',
      });
    }

    return res.render('admin/order-detail', {
      title: `Pedido ${detail.order.folio}`,
      ...detail,
      isRepartidor: req.currentUser.role === 'repartidor',
    });
  } catch (error) {
    return next(error);
  }
}

function redirectWithError(req, res, error) {
  if (error.status === 404) {
    return res.status(404).render('errors/404', {
      title: 'Pedido no encontrado',
    });
  }

  if (error.status === 403) {
    return null;
  }

  req.flash('error', error.message);
  return res.redirect(detailUrl(req.params.folio));
}

async function runAction(req, res, next, action) {
  try {
    const result = await action();
    req.flash('success', result.message);
    return res.redirect(detailUrl(result.folio));
  } catch (error) {
    if (!isAppError(error)) {
      return next(error);
    }

    const response = redirectWithError(req, res, error);

    if (response === null) {
      return next(error);
    }

    return response;
  }
}

async function transition(req, res, next) {
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    req.flash('error', Object.values(errors)[0]);
    return res.redirect(detailUrl(req.params.folio));
  }

  return runAction(req, res, next, async () => {
    const result = await OrderService.transition({
      folio: req.params.folio,
      targetStatus: req.body.estado,
      viewer: req.currentUser,
    });

    return {
      folio: result.folio,
      message: `Pedido ${result.folio}: ${
        STATUS_LABELS[result.status] || result.status
      }.`,
    };
  });
}

async function validatePayment(req, res, next) {
  return runAction(req, res, next, async () => {
    const result = await OrderService.validatePayment({
      folio: req.params.folio,
      viewer: req.currentUser,
    });

    return {
      folio: result.folio,
      message: `Pago del pedido ${result.folio} validado.`,
    };
  });
}

async function rejectPayment(req, res, next) {
  return runAction(req, res, next, async () => {
    const result = await OrderService.rejectPayment({
      folio: req.params.folio,
      viewer: req.currentUser,
    });

    return {
      folio: result.folio,
      message: `Pago del pedido ${result.folio} rechazado.`,
    };
  });
}

async function assignCourier(req, res, next) {
  const errors = collectErrors(req);

  if (hasErrors(errors)) {
    req.flash('error', Object.values(errors)[0]);
    return res.redirect(detailUrl(req.params.folio));
  }

  return runAction(req, res, next, async () => {
    const result = await OrderService.assignCourier({
      folio: req.params.folio,
      courierId: Number.parseInt(req.body.repartidorId, 10),
      viewer: req.currentUser,
    });

    return {
      folio: result.folio,
      message: `Repartidor ${result.courierName} asignado al pedido ${result.folio}.`,
    };
  });
}

module.exports = {
  index,
  show,
  transition,
  validatePayment,
  rejectPayment,
  assignCourier,
};
