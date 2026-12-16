// The two risk-free series: Adjusted (mkt.json, the default) and Original (the
// government bond yield), the norm each gives, and the choice in the one state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, settingsFor, near } from './helpers.mjs';

const api = await import('../js/modules/api.js');
const inputs = await import('../js/modules/inputs.js');
const reg = await import('../js/modules/data-registry.js');
const { shownStanding } = await import('../js/modules/shown.js');

const normOf = series => Object.fromEntries(
  D.requiredReturns(0.63, 0.25, null, null, series).map(r => [r.year, r.value]));

test('original series: January yield, the last year its latest month, two decimals', () => {
  const bond = D.bondRiskFree();
  assert.deepEqual(Object.keys(bond).map(Number), Array.from({ length: 17 }, (_, i) => 2010 + i));
  assert.equal(bond[2010], 3.47);
  assert.equal(bond[2012], 2.2);
  assert.equal(bond[2021], -0.53);
  assert.equal(bond[2022], -0.1);
  assert.equal(bond[2026], 3.56);
  for (const value of Object.values(bond)) assert.equal(value, Math.round(value * 100) / 100);
  const adjusted = D.riskFreeRates('adjusted');
  assert.equal(bond[2025], adjusted[2025]);
  assert.equal(bond[2026], adjusted[2026]);
});

test('CAPM norm: adjusted unchanged, original as the bond yield gives it', () => {
  const adjusted = normOf('adjusted');
  const original = normOf('original');
  near(assert, adjusted[2026], 6.456, 0.0005, 'adjusted 2026');
  near(assert, D.marketData()[2026].required_return, 6.456, 0.0005, 'default 2026');
  // 2.20, 2.10, -0.17 and 2.51 + 0.63 x ERP + 0.25
  near(assert, original[2012], 6.0914, 1e-9, '2012');
  near(assert, original[2014], 5.9914, 1e-9, '2014');
  near(assert, original[2020], 3.0536, 1e-9, '2020');
  near(assert, original[2024], 5.4879, 1e-9, '2024');
  near(assert, original[2025], adjusted[2025], 1e-12, '2025');
  near(assert, original[2026], adjusted[2026], 1e-12, '2026');
  near(assert, D.marketData('original')[2012].required_return, original[2012], 1e-12);
});

test('IRR does not move with the series', () => {
  const at = type => {
    const { inputs: i, values } = api.irrCurve(settingsFor(type), type);
    return values[i.years.indexOf(2026)];
  };
  near(assert, at('average'), 2.783, 0.0005, 'average');
  near(assert, at('institutional'), 4.248, 0.0005, 'institutional');
  near(assert, at('private'), 0.271, 0.0005, 'private');
  near(assert, at('foreign'), 3.831, 0.0005, 'corporate');
});

test('average tab under Original: 2012-2014 above the norm, 2023-2026 below', () => {
  const { inputs: i, values } = api.irrCurve(settingsFor('average'), 'average');
  const original = normOf('original');
  const standing = year => shownStanding(values[i.years.indexOf(year)], original[year]);
  for (const year of [2012, 2013, 2014]) assert.equal(standing(year), 'above', String(year));
  for (const year of [2023, 2024, 2025, 2026]) assert.equal(standing(year), 'below', String(year));
});

test('the mortgage-rate shift moves the original series by the same amount', async () => {
  const published = D.publishedSeries('mortgage_rate');
  await api.applyParameterChanges('mortgage_rate', [2020], [Number(published['2020']) + 1],
    0.4, 0.23, 15);
  const followed = await api.calculateRequiredReturn(0.63, 0.25, true, 'original');
  const still = await api.calculateRequiredReturn(0.63, 0.25, false, 'original');
  const index = year => followed.years.indexOf(year);
  near(assert, followed.required_return_values[index(2020)], normOf('original')[2020] + 1, 1e-9);
  near(assert, still.required_return_values[index(2020)], normOf('original')[2020], 1e-9);
  api.clearEdits();
});

test('the choice is one shared input: not the Model group, back to Adjusted on reset', () => {
  inputs.resetAll();
  assert.equal(inputs.get('rfSeries'), 'adjusted');
  assert.equal(inputs.set('rfSeries', 'bogus'), false);
  assert.equal(inputs.set('rfSeries', 'original'), true);
  assert.equal(inputs.get('rfSeries'), 'original');
  assert.ok(inputs.anyChanged());
  assert.ok(!inputs.modelChanged());
  inputs.resetAll();
  assert.equal(inputs.get('rfSeries'), 'adjusted');
  assert.ok(!inputs.anyChanged());
});

test('Data tab: the original row sits under the adjusted one, the one in force marked', () => {
  const now = { edits: {}, shared: { ...inputs.SHARED_DEFAULTS, rfSeries: 'original' },
    types: {}, changed: true };
  reg.setLiveResults({ inputs: () => now });
  const p = reg.registryPayload();
  const at = p.series.findIndex(s => s.id === 'rf');
  const row = p.series[at + 1];
  assert.equal(row.id, 'rf_original');
  assert.equal(row.source.name, 'ECB');
  assert.equal(row.values['2012'], 2.2);
  assert.equal(p.series[at].values['2012'], 5.1);
  assert.equal(p.series[at].active, false);
  assert.equal(row.active, true);
  const types = reg.investorTypesPayload(2012);
  const rf = types.rows.find(r => r.id === 'rf');
  assert.equal(rf.cells.institutional.value, 2.2);
  reg.setLiveResults(null);
});
