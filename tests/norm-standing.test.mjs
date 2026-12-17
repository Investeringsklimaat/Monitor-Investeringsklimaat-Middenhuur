// The third card's badge and run line, and the dashed reference's rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, TYPES, drawn } from './helpers.mjs';

const inputs = await import('../js/modules/inputs.js');
const R = await import('../js/modules/results.js');
const chart = await import('../js/modules/chart.js');
const { normStanding } = chart;

const years = [2010, 2011, 2012, 2013, 2014, 2015];
//            above below below  equal  above  missing
const irr = [5, 3, 2, 4.001, 6, null];
const capm = [4, 4, 4, 4, 4, 4];

test('norm standing: a run that began in an earlier year', () => {
  assert.deepEqual(normStanding(years, irr, capm, 2), { kind: 'below', since: 2011, first: false });
});

test('norm standing: the run begins in the year shown', () => {
  assert.deepEqual(normStanding(years, irr, capm, 1), { kind: 'below', since: null, first: true });
});

test('norm standing: the first year of the data has no run line', () => {
  assert.deepEqual(normStanding(years, irr, capm, 0), { kind: 'above', since: null, first: false });
});

test('norm standing: equal when rounded to two decimals, no run line', () => {
  assert.deepEqual(normStanding(years, irr, capm, 3), { kind: 'equal', since: null, first: false });
  // an equal year ends the run: the year after it begins a new one
  assert.deepEqual(normStanding(years, irr, capm, 4), { kind: 'above', since: null, first: true });
});

test('norm standing: an equal year ends the run, "since" counts from the year after it', () => {
  const ys = [2010, 2011, 2012, 2013, 2014, 2015, 2016];
  //          above above  equal  above  above  above  below
  const i = [5, 5, 3.996, 5, 5, 5, 3];
  const c = [4, 4, 4, 4, 4, 4, 4];
  assert.deepEqual(normStanding(ys, i, c, 1), { kind: 'above', since: 2010, first: false });
  assert.deepEqual(normStanding(ys, i, c, 2), { kind: 'equal', since: null, first: false });
  assert.deepEqual(normStanding(ys, i, c, 3), { kind: 'above', since: null, first: true });
  assert.deepEqual(normStanding(ys, i, c, 5), { kind: 'above', since: 2013, first: false });
  assert.deepEqual(normStanding(ys, i, c, 6), { kind: 'below', since: null, first: true });
  // strictly: 4.004 shows as 4.00, equal to the norm, so not above
  assert.deepEqual(normStanding(ys, [5, 4.004, 5], c, 2), { kind: 'above', since: null, first: true });
});

test('norm standing: a missing value has no badge and no line', () => {
  assert.deepEqual(normStanding(years, irr, capm, 5), { kind: null, since: null, first: false });
  assert.deepEqual(normStanding(years, irr, capm, -1), { kind: null, since: null, first: false });
});

// The dashed reference: the tab's own line at its defaults (the mean of the
// three types on the average's tab), shown only once an edit moves the line.
const lastOption = () => drawn[drawn.length - 1];
const refSeries = () => {
  for (let i = drawn.length - 1; i >= 0; i--) {
    const s = (drawn[i].series || []).find(x => x.id === 'ref');
    if (s) return s;
  }
  return null;
};
const legendHasRef = () => {
  for (let i = drawn.length - 1; i >= 0; i--) {
    const l = drawn[i].legend;
    if (l && l.data) return l.data.some(d => /Refer\w*[ -]IRR/.test(d.name || d));
  }
  return false;
};

// A tab's line on the page as it opens, or with the operating costs at 30%.
function lineOf(type, opCost = null) {
  inputs.restore('all');
  if (opCost !== null) inputs.set('opCost', opCost);
  const line = R.current().lines[type];
  inputs.restore('all');
  return line;
}
const defaultLine = type => lineOf(type).values;

for (const type of ['average', ...TYPES]) {
  test(`reference IRR on the ${type} tab: none at defaults, its own default line after an edit`, () => {
    const { inputs: frame, values } = lineOf(type);
    const market = D.marketData();
    const norm = frame.years.map(y => market[y]?.required_return ?? null);
    const reference = defaultLine(type);
    drawn.length = 0;
    chart.initializeChart({ clientWidth: 1000, clientHeight: 500 }, frame.years, { irr: values, norm, reference });
    assert.ok(lastOption(), 'drawn');
    assert.equal(chart.referenceDeparts(values, reference), false, 'no reference at the defaults');
    assert.equal(refSeries().lineStyle.opacity, 0, 'the dashed line is hidden');
    assert.equal(legendHasRef(), false, 'no legend row');

    // One edit: higher operating costs.
    const edited = lineOf(type, 0.30).values;
    chart.render({ irr: edited, norm, reference });
    assert.equal(chart.referenceDeparts(edited, reference), true, 'the edit moved the line');
    assert.deepEqual(refSeries().data, reference, 'the reference is this tab\'s default line');
    assert.ok(refSeries().lineStyle.opacity > 0, 'the dashed line shows');
    assert.equal(legendHasRef(), true, 'legend row');
  });
}

test('the average tab\'s reference is the mean of the three types at their defaults', () => {
  const avg = defaultLine('average');
  const legs = TYPES.map(defaultLine);
  avg.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const mean = legs.reduce((s, l) => s + l[i], 0) / legs.length;
    assert.ok(Math.abs(v - mean) < 1e-9, `year ${i}`);
  });
});
