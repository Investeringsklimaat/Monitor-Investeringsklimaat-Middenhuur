// The one state of the Investor and Model groups (js/modules/inputs.js): each
// input moves what it should and not the other card, a type keeps its own
// settings, and the restore puts every value back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D } from './helpers.mjs';

const inputs = await import('../js/modules/inputs.js');
const api = await import('../js/modules/api.js');
api.setTypeSettings(type => inputs.typeValues(type));

const irr = type => api.irrCurve(inputs.engineSettings(type), type).values.at(-1);
const capm = async () => (await api.calculateRequiredReturn(inputs.get('beta'),
  inputs.get('liqPremium'), inputs.get('rfFollowsMortgage'))).required_return_values.at(-1);

test('beta moves the norm and not the return', async () => {
  inputs.resetAll();
  const [r0, c0] = [irr('institutional'), await capm()];
  inputs.set('beta', 0.9);
  assert.equal(irr('institutional'), r0);
  assert.ok(await capm() > c0);
  inputs.resetAll();
});

test('the loan share moves the return and not the norm', async () => {
  inputs.resetAll();
  const [r0, c0] = [irr('institutional'), await capm()];
  inputs.setType('institutional', 'ltv', 0.6);
  assert.notEqual(irr('institutional'), r0);
  assert.equal(await capm(), c0);
  inputs.resetAll();
});

test('operating costs move every type and the average', () => {
  inputs.resetAll();
  const before = ['institutional', 'private', 'foreign', D.AVERAGE_TYPE].map(irr);
  inputs.set('opCost', 0.3);
  ['institutional', 'private', 'foreign', D.AVERAGE_TYPE].map(irr)
    .forEach((value, i) => assert.ok(value < before[i]));
  inputs.resetAll();
});

test('a type keeps its own settings; the others and the average follow', () => {
  inputs.resetAll();
  const avg0 = irr(D.AVERAGE_TYPE);
  inputs.setType('private', 'period', 20);
  assert.equal(inputs.typeValues('private').period, 20);
  assert.equal(inputs.typeValues('institutional').period, 15);
  assert.notEqual(irr(D.AVERAGE_TYPE), avg0);
  assert.ok(inputs.investorChanged() && !inputs.modelChanged());
  inputs.resetAll();
});

test('limits, steps and the restore', () => {
  inputs.resetAll();
  inputs.setType('foreign', 'ltv', 1.5);
  assert.equal(inputs.typeValues('foreign').ltv, 0.9);
  inputs.set('beta', 0.123);
  assert.equal(inputs.get('beta'), 0.3);
  inputs.set('rentSpread', 0.01234);
  assert.equal(inputs.get('rentSpread'), 0.012);
  inputs.set('useCpbExit', false);
  assert.ok(inputs.anyChanged());
  let calls = 0;
  const off = inputs.onChange(() => { calls += 1; });
  inputs.resetAll();
  off();
  assert.equal(calls, 1);
  assert.ok(!inputs.anyChanged());
  assert.deepEqual(inputs.sharedValues(), { ...inputs.SHARED_DEFAULTS });
  for (const type of D.AVERAGE_OF) assert.deepEqual(inputs.typeValues(type), inputs.typeDefaults(type));
});

test('the defaults give the published figures', async () => {
  inputs.resetAll();
  const near = (a, b) => Math.abs(a - b) < 0.0005;
  assert.ok(near(irr(D.AVERAGE_TYPE), 2.783));
  assert.ok(near(irr('institutional'), 4.248));
  assert.ok(near(irr('private'), 0.271));
  assert.ok(near(irr('foreign'), 3.831));
  assert.ok(near(await capm(), 6.456));
});

test('the dashed reference appears after an edit that moves the line and goes on restore', async () => {
  const { referenceDeparts } = await import('../js/modules/chart.js');
  inputs.resetAll();
  const line = () => api.irrCurve(inputs.engineSettings('institutional'), 'institutional').values;
  const reference = line();
  assert.equal(referenceDeparts(line(), reference), false);
  inputs.setType('institutional', 'ltv', 0.6);
  assert.equal(referenceDeparts(line(), reference), true);
  inputs.resetAll();
  assert.equal(referenceDeparts(line(), reference), false);
});

test('every input moves its own card and not the other', async () => {
  const cases = [
    ['opCost', 0.4, 'irr'], ['rentSpread', 0.03, 'irr'], ['longtermInflation', 0.04, 'irr'],
    ['beta', 0.5, 'capm'], ['liqPremium', 0.9, 'capm'],
    ['ltv', 0.6, 'irr', true], ['mortgage_spread', 0.025, 'irr', true], ['period', 25, 'irr', true],
  ];
  for (const [key, value, moves, perType] of cases) {
    inputs.resetAll();
    const [r0, c0] = [irr('institutional'), await capm()];
    if (perType) inputs.setType('institutional', key, value); else inputs.set(key, value);
    const [r1, c1] = [irr('institutional'), await capm()];
    if (moves === 'irr') { assert.notEqual(r1, r0, key); assert.equal(c1, c0, key); }
    else { assert.equal(r1, r0, key); assert.notEqual(c1, c0, key); }
  }
  // The growth switch moves the return only. The risk-free switch matters only
  // after a mortgage-rate edit in the curve editor; it never moves the return.
  for (const key of ['useCpbExit', 'rfFollowsMortgage']) {
    inputs.resetAll();
    const [r0, c0] = [irr('institutional'), await capm()];
    inputs.set(key, !inputs.get(key));
    const [r1, c1] = [irr('institutional'), await capm()];
    if (key === 'useCpbExit') { assert.notEqual(r1, r0, key); assert.equal(c1, c0, key); }
    else assert.equal(r1, r0, key);
  }
  inputs.resetAll();
});
