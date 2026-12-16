// How long an explanation note stays up: 60 ms a character, 4 to 10 seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { readingTime } = await import('../js/modules/demo.js');

test('reading time: 60 ms a character, at least 4 s and at most 10 s', () => {
  assert.equal(readingTime(''), 4000);
  assert.equal(readingTime('x'.repeat(50)), 4000);
  assert.equal(readingTime('x'.repeat(66)), 4000);
  assert.equal(readingTime('x'.repeat(67)), 4020);
  assert.equal(readingTime('x'.repeat(100)), 6000);
  assert.equal(readingTime('x'.repeat(166)), 9960);
  assert.equal(readingTime('x'.repeat(167)), 10000);
  assert.equal(readingTime('x'.repeat(500)), 10000);
});
