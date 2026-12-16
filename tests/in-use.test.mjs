// The figures in use: the transfer tax of the Investor group, the Data tab and
// the spreadsheet after an edit or a changed setting, the cards' change against
// the default, one rounding rule, and the foot of the chart's y axis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, TYPES, settingsFor, drawn } from './helpers.mjs';

const api = await import('../js/modules/api.js');
const inputs = await import('../js/modules/inputs.js');
const reg = await import('../js/modules/data-registry.js');
const groups = await import('../js/modules/input-groups.js');
const chart = await import('../js/modules/chart.js');
const { round2, shownDiff, shownDiffers } = await import('../js/modules/shown.js');
const { formatNumber } = await import('../js/modules/utils.js');

const now = (over = {}) => ({
  edits: api.heldEdits(),
  shared: { ...inputs.SHARED_DEFAULTS, ...over },
  types: Object.fromEntries(TYPES.map(t => [t, inputs.typeDefaults(t)])),
  changed: true,
});

// An edit as the editor makes it: one year of one parameter.
async function edit(param, year, value) {
  const s = settingsFor('institutional');
  await api.applyParameterChanges(param, [year], [value], s.ltv, s.opCost, s.period,
    s.rentSpread, s.longtermInflation, s.mortgageSpread, true, 'institutional');
}

test('N1: the Investor group gives the transfer tax in use, following an edit', async () => {
  api.clearEdits();
  assert.deepEqual(groups.transferTaxInUse(2026), { value: 8, edited: false });
  await edit('transfer_tax', 2026, 12);
  assert.deepEqual(groups.transferTaxInUse(2026), { value: 12, edited: true });
  api.clearEdits();
});

test('N2: Values per year and the first sheet give the value in use, marked', async () => {
  api.clearEdits();
  await edit('mortgage_rate', 2026, 4);
  await edit('cpb_inflation', 2026, 0.03);
  reg.setLiveResults({ inputs: () => now() });
  const p = reg.registryPayload();
  const s = id => p.series.find(x => x.id === id);
  assert.equal(s('mortgage_rate').values['2026'], 4);
  assert.equal(s('mortgage_rate').edited['2026'], true);
  assert.equal(s('mortgage_rate').edited['2025'], undefined);
  assert.equal(s('cpb_inflation').values['2026'], 3, 'a share edited, shown in %');
  // the risk-free rate follows the mortgage rate, by the points it was moved
  const published = reg.registryPayload(false).series.find(x => x.id === 'mortgage_rate').values['2026'];
  const rf = D.riskFreeRates()[2026];
  assert.ok(Math.abs(s('rf').values['2026'] - (rf + 4 - published)) < 1e-9);
  assert.equal(s('rf').edited['2026'], true);
  // the first sheet: the value in use, tinted, and its year in the last column
  const rows = reg.valueRows('nl');
  const row = rows.find(r => r[1] === s('mortgage_rate').label.nl);
  const at = rows[0].indexOf('2026');
  assert.deepEqual(row[at], { value: 4, edited: true });
  assert.equal(row[row.length - 1], '* 2026');
  assert.match(rows[0][rows[0].length - 1], /^Aangepast/);
  // nothing changed: nothing marked
  api.clearEdits();
  reg.setLiveResults({ inputs: () => ({ ...now(), changed: false }) });
  assert.ok(reg.registryPayload().series.every(x => !Object.keys(x.edited).length));
  reg.setLiveResults(null);
});

test('N3: a changed model setting is listed as an input, the effects on the settings in force', () => {
  api.clearEdits();
  reg.setLiveResults({ inputs: () => ({ ...now(), changed: false }) });
  const before = reg.investorTypesPayload(2026);
  const ltvBefore = before.rows.find(r => r.id === 'ltv').cells.private.effect;
  assert.equal(before.rows.some(r => r.edited), false, 'nothing at the defaults');
  reg.setLiveResults({ inputs: () => now({ useCpbExit: false, rfFollowsMortgage: false,
    rfSeries: 'bond', opCost: 0.22 }) });
  const p = reg.investorTypesPayload(2026);
  const row = id => p.rows.find(r => r.id === id);
  ['use_cpb_exit', 'rent_growth_used', 'value_growth_used', 'rf_follows', 'rf_series', 'op_cost', 'rf']
    .forEach(id => assert.equal(row(id).edited, true, id));
  assert.equal(row('use_cpb_exit').cells.private.text.nl, 'Uit');
  const frame = D.engineInputs(null, {}).rows[2026];
  assert.equal(row('rent_growth_used').cells.institutional.value, Number(frame.rent_growth.toFixed(10)));
  assert.ok(Number.isFinite(row('value_growth_used').cells.institutional.value));
  // the effect of the private type's loan share, on the settings in force
  const effect = row('ltv').cells.private.effect;
  assert.ok(Number.isFinite(effect));
  assert.notEqual(effect, ltvBefore);
  // and the spreadsheet lists the switch, as text
  const [, rows] = reg.comparisonRows(2026, 'en');
  const sw = rows.find(r => r[1] === 'Use CPB-based growth');
  assert.equal(sw[3], 'Off');
  assert.match(sw[sw.length - 1], /^\* all types/);
  reg.setLiveResults(null);
});

test('N4: the change against the default is the one of the figures as shown', () => {
  // operating costs 22%: the average 2026 goes from 2.78 to 2.84
  const avg = settings => api.irrCurve(settings, 'average').values.at(-1);
  const was = avg(settingsFor('institutional'));
  const nowIrr = avg({ ...settingsFor('institutional'), opCost: 0.22 });
  const capm = D.marketData()[2026].required_return;
  assert.equal(round2(was), 2.78);
  assert.equal(round2(nowIrr), 2.84);
  const irrCard = shownDiff(nowIrr, was);
  const diffCard = shownDiff(shownDiff(nowIrr, capm), shownDiff(was, capm));
  assert.equal(irrCard, 0.06);
  assert.equal(diffCard, 0.06);
  // one test for the grey change and the dashed reference line
  assert.equal(shownDiffers(2.784, 2.7832), false);
  assert.equal(shownDiffers(2.786, 2.784), true);
  assert.equal(chart.referenceDeparts([2.784], [2.7832]), false);
  assert.equal(chart.referenceDeparts([2.786], [2.784]), true);
});

test('N5: one rounding rule: beta 0.50, no premium, 2025 shows 4.90 everywhere', () => {
  const norm = D.requiredReturns(0.5, 0).find(r => r.year === 2025).value;
  assert.equal(round2(norm), 4.9, '4.895 half away from zero');
  assert.equal(formatNumber(norm, 2, 'en'), '4.90');
  assert.equal(formatNumber(norm, 2, 'nl'), '4,90');
  assert.equal(formatNumber(-1.5, 1, 'nl'), '−1,5', 'a true minus sign');
  assert.equal(round2(2.783), 2.78);
  assert.equal(round2(6.456), 6.46);
});

test('V1: the y axis goes below 0 to the next even figure where a line or a dot does', () => {
  assert.equal(chart.axisFloor([1, 2, 3]), 0);
  assert.equal(chart.axisFloor([1, -0.3]), -2);
  assert.equal(chart.axisFloor([-2.5, NaN, null]), -4);
  // the private type at its defaults: its dots in 2026 run below 0
  const { inputs: frame, values } = api.irrCurve(settingsFor('private'), 'private');
  const capm = frame.years.map(y => D.marketData()[y].required_return);
  drawn.length = 0;
  chart.setCloudBases(null, false);
  chart.initializeChart({ clientWidth: 1000, clientHeight: 500 }, frame.years, values, capm);
  const option = [...drawn].reverse().find(o => o.yAxis);
  const dots = drawn.flatMap(o => (o.series || []).filter(s => String(s.id).startsWith('cloud-')))
    .flatMap(s => s.data.map(d => d.value[1]));
  const lowest = Math.min(...dots.filter(Number.isFinite));
  assert.ok(lowest < 0, 'some dot below 0');
  assert.equal(option.yAxis.min, Math.floor(lowest / 2) * 2);
  assert.ok(option.yAxis.min <= lowest);
});
