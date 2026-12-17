// The page's choices (js/modules/page-state.js): held once, each change told
// once, a value chosen again no change.
import test from 'node:test';
import assert from 'node:assert/strict';

import './helpers.mjs';

const page = await import('../js/modules/page-state.js');

test('the page opens on the average, the line view, the mortgage rate and the Market group', () => {
  assert.equal(page.get('type'), 'average');
  assert.equal(page.get('view'), 'line');
  assert.equal(page.get('parameter'), 'mortgage_rate');
  assert.equal(page.get('group'), 'market');
  assert.equal(page.get('pageTab'), 'main-analysis');
  assert.equal(page.get('dataYear'), null);
});

test('a change is told once, to those listening for its key; the same value is no change', () => {
  const all = [];
  const types = [];
  const offAll = page.onChange(change => all.push(change));
  const offType = page.onChange('type', (value, was) => types.push([value, was]));
  assert.equal(page.set('type', 'private'), true);
  assert.equal(page.set('type', 'private'), false);
  page.set('view', 'boxplot');
  offAll();
  offType();
  page.set('type', 'average');
  page.set('view', 'line');
  assert.deepEqual(types, [['private', 'average']]);
  assert.deepEqual(all.map(c => c.key), ['type', 'view']);
});

test('an unknown choice is refused', () => {
  assert.throws(() => page.get('colour'));
  assert.throws(() => page.set('colour', 'red'));
});
