// "Restore defaults" pressed while the Market group (and so the editor) is
// hidden, as on a phone after an edit of 2026 and a switch to Investor (B2).
// The reset runs the page's own steps (modules/reset.js) on the real state,
// the real data and a real editor with no width. Whatever runs during it, the
// editor's reads of the published series and the chart rebuilt telling the
// editor (onPlotChange), must find the shared state whole: never null, never
// emptied. A check that runs at every turn of the reset's waits covers the
// moments in between. Shown again, the editor draws the defaults.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement, settingsFor } from './helpers.mjs';

const { CurveEditor } = await import('../js/modules/curve-editor.js');
const { StateManager } = await import('../js/modules/state-manager.js');
const api = await import('../js/modules/api.js');
const { restoreDefaults } = await import('../js/modules/reset.js');

test('editor redraw is safe while the published values are cleared', () => {
  const cleared = { getOriginal: () => null, values: [3.1, 3.38] };
  assert.deepEqual(CurveEditor.prototype.original.call(cleared), [3.1, 3.38]);
  const odd = { getOriginal: () => ({}), values: [1] };
  assert.deepEqual(CurveEditor.prototype.original.call(odd), [1]);
});

// What the editor and the chart's listeners read of the shared state
function whole(state, where) {
  const bad = [];
  for (const key of ['originalParamData', 'currentParamData']) {
    const d = state[key];
    if (!d || !Array.isArray(d.values) || d.values.length !== 17) bad.push(`${where}: ${key} ${d === null ? 'null' : 'not whole'}`);
  }
  if (!state.parameterStates || typeof state.parameterStates !== 'object') bad.push(`${where}: parameterStates`);
  if (!Array.isArray(state.irrData) || !state.irrData.length) bad.push(`${where}: irrData`);
  return bad;
}

test('Restore defaults with the editor hidden: the state is whole throughout, and the editor shows the defaults', async () => {
  const s = settingsFor('institutional');
  const param = 'mortgage_rate';
  const state = new StateManager();
  const first = await api.resetToDefaults('institutional');
  state.updateIRRData(first);
  state.yearsData = first.years;
  state.setCurrentParameter(param);
  const published = state.processParameterData(await api.getParameterData(param)).values;

  // The editor on a 375 px page, reading the published series as main.js does
  const problems = [];
  const container = new FakeElement('div');
  container.box = { left: 10, width: 355 };
  const editor = new CurveEditor(container, () => {}, () => {
    problems.push(...whole(state, 'editor read'));
    return state.originalParamData.values;
  });
  const band = (355 - 36 - 62) / 17;
  const xs = first.years.map((_, i) => 46 + band * (i + 0.5));
  editor.alignTo(() => ({ xs, top: 0 }));
  editor.setData(state.currentParamData.years, state.currentParamData.values, param);
  assert.equal(editor.phone, true);

  // 2026 edited to 7.5, as a tap and a typed value do
  const i2026 = first.years.indexOf(2026);
  editor.pick(i2026);
  editor.pickInput.value = '7.5';
  editor.applyPick();
  assert.equal(editor.getValues()[i2026], 7.5);
  state.updateCurrentParameterValues(editor.getValues());
  await api.applyParameterChanges(param, [2026], [7.5], s.ltv, s.opCost, s.period,
    s.rentSpread, s.longtermInflation, s.mortgageSpread, s.useCpbExit, 'institutional');

  // Investor opened: the editor has no width
  container.box = { left: 10, width: 0 };

  // Listeners at every turn of the reset's waits
  let done = false;
  const watcher = (async () => {
    while (!done) { problems.push(...whole(state, 'between steps')); await null; }
  })();
  await restoreDefaults({
    state, param, investorType: 'institutional', editor,
    // The chart rebuilt tells the editor at once (onPlotChange)
    rebuildChart: () => { problems.push(...whole(state, 'chart rebuilt')); editor.align(); editor.draw(true); },
  });
  done = true;
  await watcher;

  assert.deepEqual(problems, [], 'no null or emptied state at any moment');
  assert.equal(state.originalParamData.values[i2026], published[i2026]);
  assert.equal(state.currentParamData.values[i2026], published[i2026], '2026 back to its default in the state');
  assert.equal(editor.getValues()[i2026], published[i2026], 'and in the editor');
  assert.deepEqual(api.heldEdits(), {}, 'no edit held');
  assert.deepEqual(Object.keys(state.parameterStates), [param], 'other parameters are read again');

  // Market opened again: drawn once, with the default
  const drawn = [];
  editor.chart.setOption = option => drawn.push(option);
  container.box = { left: 10, width: 355 };
  editor.refresh();
  assert.equal(drawn.length, 1);
  const edit = drawn[0].series.find(x => x.id === 'edit');
  assert.equal(edit.data.length, 17);
  assert.equal(edit.data[i2026].value[1], published[i2026]);
  assert.equal(editor.phone, true);
});

test('a reset replaces the state in one step and keeps nothing of the edit', async () => {
  const state = new StateManager();
  const defaults = await api.resetToDefaults(null);
  state.updateIRRData(defaults);
  state.yearsData = defaults.years;
  state.setCurrentParameter('monthly_rent');
  state.processParameterData(await api.getParameterData('monthly_rent'));
  state.updateCurrentParameterValues(state.currentParamData.values.map(v => v + 100));
  state.setCurrentParameter('mortgage_rate');
  state.processParameterData(await api.getParameterData('mortgage_rate'));
  const before = state.originalParamData;
  const read = await api.getParameterData('mortgage_rate');
  const series = state.resetTo(defaults, 'mortgage_rate', read);
  assert.notEqual(state.originalParamData, before, 'a new object, not the old one changed');
  // Over the chart's years
  const atYear = (list, year) => list[read.years.indexOf(year)];
  assert.deepEqual(series.years, defaults.years);
  assert.deepEqual(series.values, defaults.years.map(y => atYear(read.values, y)));
  assert.deepEqual(state.originalParamData.values, defaults.years.map(y => atYear(read.original, y)));
  assert.equal(state.currentParam, 'mortgage_rate');
  assert.equal(state.hasParameterState('monthly_rent'), false, 'the edited rent is read again');
  assert.deepEqual(state.irrData, defaults.irr_values);
});

// The parameter's reading fails during the reset: the edits are gone from the
// calculation, so the state and the editor must not keep showing one.
test('a reset whose parameter reading failed goes back to the published series held', async () => {
  const state = new StateManager();
  const defaults = await api.resetToDefaults(null);
  state.updateIRRData(defaults);
  state.yearsData = defaults.years;
  state.setCurrentParameter('mortgage_rate');
  const published = state.processParameterData(await api.getParameterData('mortgage_rate')).values;
  state.updateCurrentParameterValues(published.map(v => v + 1));
  assert.notDeepEqual(state.currentParamData.values, published);

  const series = state.resetTo(defaults, 'mortgage_rate', null);
  assert.equal(series.param, 'mortgage_rate');
  assert.deepEqual(series.values, published, 'the editor is given the published series');
  assert.deepEqual(state.currentParamData.values, published, 'the edit is gone from the state');
  assert.deepEqual(state.originalParamData.values, published);
  assert.equal(state.hasParameterState('mortgage_rate'), true);
});

// A reading without returns or years leaves the ones held, as setIRRData does,
// and never puts null in their place.
test('a reset with empty returns keeps the returns held', async () => {
  const state = new StateManager();
  const defaults = await api.resetToDefaults(null);
  state.updateIRRData(defaults);
  state.yearsData = defaults.years;
  state.resetTo({ years: [], irr_values: [], required_return_values: defaults.required_return_values },
    'mortgage_rate', await api.getParameterData('mortgage_rate'));
  assert.deepEqual(state.irrData, defaults.irr_values);
  assert.deepEqual(state.globalIRRData, defaults.irr_values);
  assert.deepEqual(state.yearsData, defaults.years);
});
