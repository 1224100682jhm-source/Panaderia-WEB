'use strict';

const CatalogService = require('../services/CatalogService');

async function index(req, res, next) {
  try {
    const promotions = await CatalogService.listPromotions();

    return res.render('public/promotions', {
      title: 'Promociones',
      promotions,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { index };
