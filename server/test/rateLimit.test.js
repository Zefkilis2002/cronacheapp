const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRateLimit } = require('../lib/rateLimit');

const call = (middleware, ip = '1.1.1.1') => {
  const result = { passed: false, status: 200, headers: {} };
  const res = {
    set: (name, value) => { result.headers[name] = value; return res; },
    status: code => { result.status = code; return res; },
    json: body => { result.body = body; return res; },
  };
  middleware({ ip }, res, () => { result.passed = true; });
  return result;
};

test('blocks a client past the limit and reports when to retry', () => {
  let time = 0;
  const middleware = createRateLimit({ limit: 2, windowMs: 60000, now: () => time });

  assert.equal(call(middleware).passed, true);
  assert.equal(call(middleware).passed, true);
  time = 15000;
  const blocked = call(middleware);

  assert.equal(blocked.passed, false);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers['Retry-After'], '45');
});

test('counts each client separately and starts again after the window', () => {
  let time = 0;
  const middleware = createRateLimit({ limit: 1, windowMs: 1000, now: () => time });

  assert.equal(call(middleware, 'a').passed, true);
  assert.equal(call(middleware, 'b').passed, true);
  assert.equal(call(middleware, 'a').passed, false);
  time = 1000;
  assert.equal(call(middleware, 'a').passed, true);
});

test('keeps the number of tracked clients bounded', () => {
  const middleware = createRateLimit({ limit: 1, windowMs: 1000, maxKeys: 2, now: () => 0 });

  ['a', 'b', 'c'].forEach(ip => call(middleware, ip));

  assert.equal(call(middleware, 'c').passed, false);
  // «a» è stata scartata per fare posto, quindi riparte da zero.
  assert.equal(call(middleware, 'a').passed, true);
});
