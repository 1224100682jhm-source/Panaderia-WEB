'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { createSessionMiddleware } = require('./config/session');
const routes = require('./routes');
const flash = require('./middlewares/flash');
const originCheck = require('./middlewares/origin');
const { loadUser } = require('./middlewares/auth');
const { notFound, errorHandler } = require('./middlewares/errors');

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

app.use((req, res, next) => {
  res.locals.currentUser = null;
  res.locals.can = () => false;
  res.locals.currentPath = req.path;
  res.locals.currentUrl = req.originalUrl;
  res.locals.flash = [];
  next();
});

app.use(flash);
app.use(loadUser);
app.use(originCheck);

app.use(routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
