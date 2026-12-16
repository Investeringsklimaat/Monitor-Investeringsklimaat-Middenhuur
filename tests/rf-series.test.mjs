// The two risk-free series: published (mkt.json, the default) and bond (the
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

test('bond series: January yield, the last year its latest month, two decimals', () => {
  const bond = D.bondRiskFree();
  assert.deepEqual(Object.keys(bond).map(Number), Array.from({ length: 17 }, (_, i) => 2010 + i));
  assert.equal(bond[2010], 3.47);
  assert.equal(bond[2012], 2.2);
  assert.equal(bond[2021], -0.53);
  assert.equal(bond[2022], -0.1);
  assert.equal(bond[2026], 3.56);
  for (const value of Object.values(bond)) assert.equal(value, Math.round(value * 100) / 100);
  const published = D.riskFreeRates('published');
  assert.equal(bond[2025], published[2025]);
  assert.equal(bond[2026], published[2026]);
});

test('CAPM norm: published unchanged, bond as the bond yield gives it', () => {
  const published = normOf('published');
  const bond = normOf('bond');
  near(assert, published[2026], 6.456, 0.0005, 'published 2026');
  near(assert, D.marketData()[2026].required_return, 6.456, 0.0005, 'default 2026');
  // 2.20, 2.10, -0.17 and 2.51 + 0.63 x ERP + 0.25
  near(assert, bond[2012], 6.0914, 1e-9, '2012');
  near(assert, bond[2014], 5.9914, 1e-9, '2014');
  near(assert, bond[2020], 3.0536, 1e-9, '2020');
  near(assert, bond[2024], 5.4879, 1e-9, '2024');
  near(assert, bond[2025], published[2025], 1e-12, '2025');
  near(assert, bond[2026], published[2026], 1e-12, '2026');
  near(assert, D.marketData('bond')[2012].required_return, bond[2012], 1e-12);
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

test('average tab with the bond yield: 2012-2014 above the norm, 2023-2026 below', () => {
  const { inputs: i, values } = api.irrCurve(settingsFor('average'), 'average');
  const bond = normOf('bond');
  const standing = year => shownStanding(values[i.years.indexOf(year)], bond[year]);
  for (const year of [2012, 2013, 2014]) assert.equal(standing(year), 'above', String(year));
  for (const year of [2023, 2024, 2025, 2026]) assert.equal(standing(year), 'below', String(year));
});

test('the mortgage-rate shift moves the bond series by the same amount', async () => {
  const published = D.publishedSeries('mortgage_rate');
  await api.applyParameterChanges('mortgage_rate', [2020], [Number(published['2020']) + 1],
    0.4, 0.23, 15);
  const followed = await api.calculateRequiredReturn(0.63, 0.25, true, 'bond');
  const still = await api.calculateRequiredReturn(0.63, 0.25, false, 'bond');
  const index = year => followed.years.indexOf(year);
  near(assert, followed.required_return_values[index(2020)], normOf('bond')[2020] + 1, 1e-9);
  near(assert, still.required_return_values[index(2020)], normOf('bond')[2020], 1e-9);
  api.clearEdits();
});

test('the choice is one shared input: not the Model group, back to published on reset', () => {
  inputs.resetAll();
  assert.equal(inputs.get('rfSeries'), 'published');
  assert.equal(inputs.set('rfSeries', 'bogus'), false);
  assert.equal(inputs.set('rfSeries', 'bond'), true);
  assert.equal(inputs.get('rfSeries'), 'bond');
  assert.ok(inputs.anyChanged());
  assert.ok(!inputs.modelChanged());
  inputs.resetAll();
  assert.equal(inputs.get('rfSeries'), 'published');
  assert.ok(!inputs.anyChanged());
});

test('Data tab: the risk-free rate and the bond yield rows as before, the one in force marked', () => {
  const plain = reg.registryPayload();
  const ids = plain.series.map(s => s.id);
  const at = ids.indexOf('rf');
  assert.equal(ids[at + 1], 'bond_10y');
  assert.equal(ids.filter(id => id === 'bond_10y').length, 1);
  assert.equal(plain.series.length, D.data().registry.series.length);
  assert.equal(plain.rfSeries, 'published');
  assert.equal(plain.series[at].active, true);
  assert.equal(plain.series[at + 1].active, false);
  const bondRow = plain.series[at + 1];
  assert.equal(bondRow.label.en, 'Dutch 10-year government bond yield');
  assert.equal(bondRow.source.name, 'ECB');
  for (const [year, value] of Object.entries(D.bondRiskFree())) {
    near(assert, bondRow.values[String(year)], value, 0.005, `bond ${year}`);
  }
  const rows = reg.valueRows('en');
  assert.equal(rows.at(-1)[0], 'Risk-free rate in use: Risk-free rate');
  assert.equal(reg.valueRows('nl').at(-1)[0], 'Risicovrije rente in gebruik: Risicovrije rente');

  const now = { edits: {}, shared: { ...inputs.SHARED_DEFAULTS, rfSeries: 'bond' },
    types: {}, changed: true };
  reg.setLiveResults({ inputs: () => now });
  const p = reg.registryPayload();
  assert.equal(p.rfSeries, 'bond');
  assert.equal(p.series[at].id, 'rf');
  assert.equal(p.series[at].values['2012'], 5.1);
  near(assert, p.series[at + 1].values['2012'], 2.2, 0.005);
  assert.equal(p.series[at].active, false);
  assert.equal(p.series[at + 1].active, true);
  assert.equal(reg.valueRows('en').at(-1)[0], 'Risk-free rate in use: Dutch 10-year government bond yield');
  assert.equal(reg.valueRows('nl').at(-1)[0], 'Risicovrije rente in gebruik: Rendement 10-jarige Nederlandse staatsobligatie');
  const types = reg.investorTypesPayload(2012);
  const rf = types.rows.find(r => r.id === 'rf');
  assert.equal(rf.cells.institutional.value, 2.2);
  reg.setLiveResults(null);
});
