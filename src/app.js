'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { createSessionMiddleware } = require('./config/session');
const routes = require('./routes');
const flash = require('./middlewares/flash');
const saveSessionBeforeRedirect = require('./middlewares/sessionPersistence');
const originCheck = require('./middlewares/origin');
const { csrfProtection } = require('./middlewares/csrf');
const { loadUser } = require('./middlewares/auth');
const { notFound, errorHandler } = require('./middlewares/errors');
const { formatMoney, formatPercent } = require('./utils/money');
const { formatDate, formatDateTime } = require('./utils/dates');

const app = express();

app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        fontSrc: ["'self'", 'https:'],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tailwindcss.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.tailwindcss.com'],
      },
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(createSessionMiddleware());
app.use(saveSessionBeforeRedirect);

app.use((req, res, next) => {
  const cart = req.session && Array.isArray(req.session.cart) ? req.session.cart : [];
  const cartCount = cart.reduce((total, item) => {
    const quantity = Number.parseInt(item && item.quantity, 10);
    return total + (Number.isInteger(quantity) && quantity > 0 ? quantity : 0);
  }, 0);

  res.locals.currentUser = null;
  res.locals.can = () => false;
  res.locals.currentPath = req.path;
  res.locals.currentUrl = req.originalUrl;
  res.locals.csrfToken = '';
  res.locals.flash = [];
  res.locals.cartCount = cartCount;
  res.locals.formatMoney = formatMoney;
  res.locals.formatPercent = formatPercent;
  res.locals.formatDate = formatDate;
  res.locals.formatDateTime = formatDateTime;
  next();
});

app.use(flash);
app.use(loadUser);
// El origen se valida antes de aceptar una petición mutable. Después, toda
// operación no segura exige el token CSRF ligado a la sesión.
app.use(originCheck);
app.use(csrfProtection);

app.use(routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
