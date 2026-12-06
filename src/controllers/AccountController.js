'use strict';

function show(req, res) {
  return res.render('account/profile', {
    title: 'Mi perfil',
  });
}

module.exports = { show };
