'use strict';

function index(req, res) {
  return res.render('home', {
    title: 'Panadería Dulces Delicias',
  });
}

module.exports = { index };
