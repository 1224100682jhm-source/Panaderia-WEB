'use strict';

const CatalogService = require('../services/CatalogService');

const CATEGORY_CARD_LABELS = Object.freeze({
  'pan dulce': { label: 'Pan Dulce', icon: '🥐' },
  'pan salado': { label: 'Pan Salado', icon: '🥖' },
  pasteles: { label: 'Repostería', icon: '🍰' },
  bebidas: { label: 'Bebidas', icon: '☕' },
});

async function index(req, res, next) {
  try {
    const categories = await CatalogService.listCategories();

    return res.render('home', {
      title: 'Panadería Dulces Delicias',
      categories: categories.map((category) => {
        const presentation = CATEGORY_CARD_LABELS[category.name.toLocaleLowerCase('es')];
        return {
          ...category,
          label: presentation ? presentation.label : category.name,
          icon: presentation ? presentation.icon : '🥐',
        };
      }),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { index };
