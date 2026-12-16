// Figures as shown: the difference beside the IRR and the norm is the one of
// the two figures as they stand on the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { round2, shownDiff, shownStanding } = await import('../js/modules/shown.js');
const { normStanding, periodsOf } = await import('../js/modules/chart.js');

test('round2: two decimals, half away from zero, null without a value', () => {
  assert.equal(round2(2.783), 2.78);
  assert.equal(round2(6.456), 6.46);
  assert.equal(round2(-0.125), -0.13);
  assert.equal(round2(0.125), 0.13);
  assert.equal(round2(-0.001), 0);
  assert.ok(Object.is(round2(-0.001), 0), 'no negative zero');
  assert.equal(round2(null), null);
  assert.equal(round2(NaN), null);
});

test('shownDiff: 2.783 against 6.456 is 2.78 − 6.46 = −3.68', () => {
  assert.equal(shownDiff(2.783, 6.456), -3.68);
  // the unrounded difference would show as −3.67
  assert.equal(Math.round((2.783 - 6.456) * 100) / 100, -3.67);
  assert.equal(shownDiff(null, 6.456), null);
  assert.equal(shownDiff(2.783, undefined), null);
});

test('shownStanding: equal once both show the same figure', () => {
  assert.equal(shownStanding(4.004, 3.996), 'equal');   // 4.00 and 4.00
  assert.equal(shownStanding(4.006, 3.996), 'above');   // 4.01 and 4.00
  assert.equal(shownStanding(2.783, 6.456), 'below');
  assert.equal(shownStanding(null, 1), null);
});

test('the badge and the periods follow the figures as shown', () => {
  const years = [2020, 2021, 2022];
  // 2021: 4.004 and 3.996 differ by 0.008, which rounds to 0.01, but both
  // show as 4.00: at the norm, and the period goes on as at or above.
  const irr = [5, 4.004, 2];
  const capm = [4, 3.996, 4];
  assert.deepEqual(normStanding(years, irr, capm, 1), { kind: 'equal', since: null, first: false });
  assert.deepEqual(periodsOf(irr, capm).map(p => [p.kind, p.start, p.end]),
    [['above', 0, 1], ['below', 2, 2]]);
  // 4.006 against 4.005: both 4.01 shown, equal, though IRR is above unrounded
  assert.equal(normStanding([2020], [4.006], [4.005], 0).kind, 'equal');
  // 3.994 against 4.004: 3.99 and 4.00, below
  assert.equal(normStanding([2020], [3.994], [4.004], 0).kind, 'below');
});
