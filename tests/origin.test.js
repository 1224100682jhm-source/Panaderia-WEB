'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const originCheck = require('../src/middlewares/origin');

function runMiddleware({ origin, session = {}, body = {}, method = 'POST' }) {
  const req = {
    method,
    path: '/',
    body,
    session,
    get(name) {
      if (name.toLowerCase() === 'origin') {
        return origin;
      }
      if (name.toLowerCase() === 'host') {
        return 'localhost:8080';
      }
      if (name.toLowerCase() === 'accept') {
        return 'application/json';
      }
      return undefined;
    },
  };
  const res = {
    locals: {},
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(bodyValue) {
      this.body = bodyValue;
      return this;
    },
  };
  let continued = false;

  originCheck(req, res, () => {
    continued = true;
  });

  return { req, res, continued };
}

test('A request with a null origin is allowed only with its session CSRF token', () => {
  const get = runMiddleware({ method: 'GET', session: {}, origin: undefined });
  const token = get.req.session.csrfToken;

  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(get.res.locals.csrfToken, token);

  const allowed = runMiddleware({
    origin: 'null',
    session: get.req.session,
    body: { _csrf: token },
  });
  assert.equal(allowed.continued, true);

  const missingToken = runMiddleware({
    origin: 'null',
    session: get.req.session,
  });
  assert.equal(missingToken.continued, false);
  assert.equal(missingToken.res.statusCode, 403);

  const incorrectToken = runMiddleware({
    origin: 'null',
    session: get.req.session,
    body: { _csrf: `${token}invalid` },
  });
  assert.equal(incorrectToken.continued, false);
  assert.equal(incorrectToken.res.statusCode, 403);
});

test('A foreign origin remains forbidden', () => {
  const result = runMiddleware({ origin: 'https://evil.example' });

  assert.equal(result.continued, false);
  assert.equal(result.res.statusCode, 403);
});
