// The Data tab's table of investor types after an edit: the inputs listed
// beside the results are the ones the results were worked out with, marked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TYPES } from './helpers.mjs';

const reg = await import('../js/modules/data-registry.js');
const inputs = await import('../js/modules/inputs.js');

const defaults = () => ({
  edits: {}, shared: { ...inputs.SHARED_DEFAULTS },
  types: Object.fromEntries(TYPES.map(t => [t, inputs.typeDefaults(t)])), changed: false,
});

test('no edits: no value marked, nothing added to the export', () => {
  reg.setLiveResults({ inputs: defaults });
  const p = reg.investorTypesPayload(2026);
  assert.equal(p.rows.some(r => r.edited), false);
  const [, rows] = reg.comparisonRows(2026, 'en');
  assert.ok(rows.slice(1).every(r => r.length === 0 || !r[r.length - 1]), 'edited column empty');
  reg.setLiveResults(null);
});

test('an edited price and loan share are listed as used, and marked', () => {
  const now = defaults();
  now.edits = { property_price: { modified: { 2026: 450000 } } };
  now.types.private = { ...now.types.private, ltv: 0.5 };
  now.shared.beta = 0.7;
  now.changed = true;
  reg.setLiveResults({ inputs: () => now });
  const p = reg.investorTypesPayload(2026);
  const row = id => p.rows.find(r => r.id === id);
  TYPES.forEach(t => {
    assert.equal(row('property_price').cells[t].value, 450000, `price ${t}`);
    assert.equal(row('property_price').cells[t].edited, true);
    assert.equal(row('beta').cells[t].value, 0.7);
  });
  assert.equal(row('property_price').edited, true);
  assert.equal(row('ltv').cells.private.value, 50);
  assert.equal(row('ltv').cells.private.edited, true);
  assert.notEqual(row('ltv').cells.institutional.edited, true, 'an unchanged type is not marked');
  // The effect under the edited value is worked out on the settings in force
  // (beta moves only the norm): 50% against the institutional 40%
  const effect = row('ltv').cells.private.effect;
  assert.ok(Number.isFinite(effect), 'an effect under the edited value');
  reg.setLiveResults(null);
  const before = reg.investorTypesPayload(2026).rows.find(r => r.id === 'ltv').cells.private.effect;
  reg.setLiveResults({ inputs: () => now });
  assert.notEqual(effect, before, 'not the effect at 75%');

  const [, rows] = reg.comparisonRows(2026, 'nl');
  const head = rows[0];
  const col = head.length - 1;
  assert.match(head[col], /Aangepast/);
  const price = rows.find(r => r[1] === 'Gemiddelde verkoopprijs' || r[3] === 450000);
  assert.ok(price, 'price row in the export');
  assert.equal(price[3], 450000);
  assert.match(price[col], /^\* alle typen/);
  const ltv = rows.find(r => r[1] === 'Loan-to-value (LTV)');
  assert.equal(ltv[col], '* Particulier');
  assert.ok(rows.some(r => typeof r[0] === 'string' && r[0].startsWith('* Aangepast')), 'legend');
  reg.setLiveResults(null);
});
