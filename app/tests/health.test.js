'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { __test } = require('../src/health');

test('overallStatus: both ok', () => {
  assert.equal(__test.overallStatus({ status: 'ok' }, { status: 'ok' }), 'ok');
});

test('overallStatus: not configured is demo', () => {
  assert.equal(
    __test.overallStatus({ status: 'not_configured' }, { status: 'not_configured' }),
    'demo',
  );
});

test('overallStatus: one failure is degraded', () => {
  assert.equal(__test.overallStatus({ status: 'ok' }, { status: 'error' }), 'degraded');
  assert.equal(__test.overallStatus({ status: 'unavailable' }, { status: 'ok' }), 'degraded');
});

test('safeError masks passwords', () => {
  const message = __test.safeError(new Error('connect failed password=secret123 host=db'));
  assert.match(message, /password=\*\*\*/);
  assert.doesNotMatch(message, /secret123/);
});
