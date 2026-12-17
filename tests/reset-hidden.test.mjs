// "Restore defaults" pressed while the Market group (and so the editor) is
// hidden, as on a phone after an edit of 2026 and a switch to Investor (B2).
// The edit is held in the model inputs (js/modules/inputs.js), which the
// Market group (js/modules/market-group.js) writes every editor change into.
// The reset takes it out there in one change; the editor, which has no width
// meanwhile, measures and draws nothing, holds the published value, and once
// shown again draws once, with the default.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';

const { CurveEditor } = await import('../js/modules/curve-editor.js');
const inputs = await import('../js/modules/inputs.js');
const { initMarketGroup } = await import('../js/modules/market-group.js');

const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);

test('an editor with no published values measures an edit against its own', () => {
  const cleared = { published: [], values: [3.1, 3.38] };
  assert.deepEqual(CurveEditor.prototype.original.call(cleared), [3.1, 3.38]);
  const odd = { published: [1, 2, 3], values: [1] };
  assert.deepEqual(CurveEditor.prototype.original.call(odd), [1]);
});

// The Market group on a 375 px page, its editor on the chart's years
const container = new FakeElement('div');
container.box = { left: 10, width: 355 };
const editor = initMarketGroup({ container, years: YEARS });
const band = (355 - 36 - 62) / 17;
editor.alignTo(() => ({ xs: YEARS.map((_, i) => 46 + band * (i + 0.5)), top: 0 }));

test('Restore defaults with the editor hidden: one change, and the editor shows the defaults', () => {
  inputs.restore('all');
  const published = inputs.yearSeries('mortgage_rate', YEARS).published;
  assert.equal(editor.phone, true);

  // 2026 edited to 7.5, as a tap and a typed value do
  const i2026 = YEARS.indexOf(2026);
  editor.pick(i2026);
  editor.pickInput.value = '7.5';
  editor.applyPick();
  assert.equal(editor.getValues()[i2026], 7.5);
  assert.equal(inputs.value('year:mortgage_rate:2026'), 7.5, 'the edit is in the model inputs');
  assert.ok(inputs.anyChanged());

  // Investor opened: the editor has no width
  container.box = { left: 10, width: 0 };
  const drawn = [];
  const setOption = editor.chart.setOption;
  editor.chart.setOption = option => drawn.push(option);

  const changes = [];
  const off = inputs.onChange(change => changes.push(change));
  inputs.restoreGroups({ source: 'reset', phase: 'done' });
  off();
  assert.equal(changes.length, 1, 'one change');
  assert.deepEqual(changes[0].params, ['mortgage_rate']);
  assert.deepEqual(inputs.heldEdits(), {}, 'no edit held');
  assert.equal(editor.getValues()[i2026], published[i2026], 'the editor holds the published value');
  assert.equal(drawn.length, 0, 'nothing drawn while hidden');

  // Market opened again: drawn once, with the default
  container.box = { left: 10, width: 355 };
  editor.refresh();
  assert.equal(drawn.length, 1);
  const edit = drawn[0].series.find(x => x.id === 'edit');
  assert.equal(edit.data.length, 17);
  assert.equal(edit.data[i2026].value[1], published[i2026]);
  assert.equal(editor.phone, true);
  editor.chart.setOption = setOption;
});

test('an edit made elsewhere reaches the editor; its own edits are not handed back to it', () => {
  inputs.restore('all');
  const i2020 = YEARS.indexOf(2020);
  inputs.write('year:mortgage_rate:2020', 6, { source: 'test', phase: 'done' });
  assert.equal(editor.getValues()[i2020], 6, 'the series shown follows the inputs');
  inputs.write('year:monthly_rent:2020', 1500, { source: 'test', phase: 'done' });
  assert.equal(editor.getValues()[i2020], 6, 'another series leaves it alone');
  // The editor's own change is written with its phase
  const changes = [];
  const off = inputs.onChange(change => changes.push(change));
  editor.pick(i2020);
  editor.pickInput.value = '6.5';
  editor.applyPick();
  off();
  assert.equal(changes.length, 1);
  assert.equal(changes[0].source, 'editor');
  assert.equal(changes[0].phase, 'done');
  assert.equal(inputs.value('year:mortgage_rate:2020'), 6.5);
  inputs.restore('all');
});
