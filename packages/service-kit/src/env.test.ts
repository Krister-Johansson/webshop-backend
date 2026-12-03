import assert from 'node:assert/strict';
import { test } from 'node:test';

import { env, envInt } from './env.ts';

test('env falls back when the variable is missing or empty', () => {
  delete process.env.WEBSHOP_TEST;
  assert.equal(env('WEBSHOP_TEST', 'x'), 'x');
  process.env.WEBSHOP_TEST = '';
  assert.equal(env('WEBSHOP_TEST', 'x'), 'x');
  process.env.WEBSHOP_TEST = 'y';
  assert.equal(env('WEBSHOP_TEST', 'x'), 'y');
});

test('envInt falls back on a value that is not a number', () => {
  process.env.WEBSHOP_TEST = 'abc';
  assert.equal(envInt('WEBSHOP_TEST', 3), 3);
  process.env.WEBSHOP_TEST = '7';
  assert.equal(envInt('WEBSHOP_TEST', 3), 7);
});
