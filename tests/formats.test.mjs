// Numbers follow the page's language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { formatNumber, formatSigned } = await import('../js/modules/utils.js');

test('decimals: comma in NL, point in EN', () => {
  assert.equal(formatNumber(2.783, 2, 'nl'), '2,78');
  assert.equal(formatNumber(2.783, 2, 'en'), '2.78');
});

test('thousands separators for rent and price, plain while editing', () => {
  assert.equal(formatNumber(365000, 0, 'nl', { grouping: true }), '365.000');
  assert.equal(formatNumber(365000, 0, 'en', { grouping: true }), '365,000');
  assert.equal(formatNumber(365000, 0, 'nl'), '365000');
});

test('signed differences use a true minus, and no sign on zero', () => {
  assert.equal(formatSigned(-3.674, 2, 'nl'), '−3,67');
  assert.equal(formatSigned(-3.674, 2, 'en'), '−3.67');
  assert.equal(formatSigned(0.004, 2, 'en'), '0.00');
  assert.equal(formatSigned(1, 2, 'en'), '+1.00');
});
