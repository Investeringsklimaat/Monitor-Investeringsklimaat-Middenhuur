// Which year the cards show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createYearState } from '../js/modules/year-state.js';

const years = Array.from({ length: 17 }, (_, i) => 2010 + i);
const fresh = (seen = []) => {
  const s = createYearState(snap => seen.push(snap));
  s.setYears(years);
  return s;
};

test('default is the latest year', () => {
  assert.equal(fresh().shown(), 2026);
});

test('hover shows that year; leaving goes back to the default', () => {
  const s = fresh();
  s.hover(2015);
  assert.equal(s.shown(), 2015);
  s.leave();
  assert.equal(s.shown(), 2026);
});

test('pin and unpin', () => {
  const s = fresh();
  s.click(2017);
  assert.equal(s.pinned(), 2017);
  s.hover(2012);
  assert.equal(s.shown(), 2012, 'hover wins over the pin');
  s.leave();
  assert.equal(s.shown(), 2017, 'back to the pinned year');
  s.click(2017);
  assert.equal(s.pinned(), null, 'a second click unpins');
  s.click(2019);
  s.unpin();
  assert.equal(s.shown(), 2026, 'the × unpins');
});

test('the curve editor holds a year until release', () => {
  const s = fresh();
  s.click(2011);
  s.hover(2013);
  s.hold(2020);
  assert.equal(s.shown(), 2020);
  assert.equal(s.snapshot().source, 'editor');
  s.release();
  assert.equal(s.shown(), 2013, 'back to the hover');
  s.leave();
  assert.equal(s.shown(), 2011, 'back to the pin');
});

test('unknown years are ignored, and changes are reported', () => {
  const seen = [];
  const s = fresh(seen);
  s.click('2014');
  assert.equal(s.pinned(), 2014);
  s.hover(1999);
  assert.equal(s.shown(), 2014);
  s.setYears(years.slice(0, 3));
  assert.equal(s.pinned(), null);
  assert.equal(s.shown(), 2012);
  assert.ok(seen.length > 0);
});
