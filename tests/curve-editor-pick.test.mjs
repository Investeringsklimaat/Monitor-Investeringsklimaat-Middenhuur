// The phone's one field in the curve editor, driven as a touch screen drives
// it: a tap on a year in the editor or the chart keeps the keyboard in the
// field (its touchend is cancelled), so no blur, change or second focus comes.
// The real CurveEditor is built in a stand-in box 355 px wide, with the year
// positions a 375 px chart gives, and the year the cards show is the real
// year state's. The picked year, the typed text and the year shown must move
// together by the editor's own calls.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';
import { createYearState } from '../js/modules/year-state.js';
import i18n from '../js/i18n.js';

const { CurveEditor } = await import('../js/modules/curve-editor.js');

const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
const PUBLISHED = YEARS.map((_, i) => +(2 + i * 0.1).toFixed(2));
const at = year => YEARS.indexOf(year);

// A 375 px page: the editor's box from 10 to 365, the chart's years about
// 15 px apart, which is a phone's spacing. width 1020 gives a wide page whose
// years are about 54 px apart, with a row of fields as on a tablet.
function phoneEditor(width = 375) {
  const container = new FakeElement('div');
  container.box = { left: 10, width: width - 20 };
  const state = createYearState();
  state.setYears(YEARS);
  const held = [];
  const edits = [];
  const editor = new CurveEditor(
    container,
    (values, finished) => edits.push({ values, finished }),
    year => {
      held.push(year);
      if (year === null || year === undefined) state.release();
      else state.hold(year);
    },
  );
  const band = (width - 20 - 36 - 62) / YEARS.length;
  const xs = YEARS.map((_, i) => 46 + band * (i + 0.5));
  editor.alignTo(() => ({ xs, top: 0 }));
  editor.setData(YEARS, PUBLISHED, 'mortgage_rate', PUBLISHED);
  // A tap on a year in the editor: zrender's click at that year's x
  const tapEditor = year => editor.chart.getZr().fire('click', { offsetX: xs[at(year)] - 10, offsetY: 40 });
  // A tap on a year in the chart, as main.js and chart.js pass it on: the
  // year is pinned, then picked in the editor
  const tapChart = year => { state.click(year); editor.pickFromChart(year); };
  return { editor, state, held, edits, tapEditor, tapChart, container };
}

test('the stand-in editor works as on a phone', () => {
  const { editor } = phoneEditor();
  assert.equal(editor.phone, true);
  assert.equal(editor.xs.length, 17);
});

test('editor: tap a year, then another: the cards show the second at once', () => {
  const { editor, state, held, tapEditor } = phoneEditor();
  tapEditor(2010);
  assert.equal(state.shown(), 2010);
  tapEditor(2026);
  assert.equal(editor.picked, at(2026));
  assert.equal(held.at(-1), 2026, 'the editor holds the year tapped last');
  assert.equal(state.shown(), 2026, 'the cards are on 2026, not on 2010');
});

test('chart: tap a year, then another: the cards show the second at once', () => {
  const { state, tapChart } = phoneEditor();
  tapChart(2017);
  assert.equal(state.shown(), 2017);
  tapChart(2019);
  assert.equal(state.pinned(), 2019, 'the chip is on 2019');
  assert.equal(state.shown(), 2019, 'and so are the cards');
});

test('a typed value is applied when another year is tapped in the editor', () => {
  const { editor, state, edits, tapEditor } = phoneEditor();
  i18n.currentLanguage = 'en';
  tapEditor(2021);
  editor.pickInput.value = '3.3';
  tapEditor(2015);
  assert.equal(editor.getValues()[at(2021)], 3.3, '2021 took the typed value');
  assert.equal(edits.at(-1).finished, true, 'and the page was told, as on Enter');
  assert.equal(editor.picked, at(2015));
  assert.equal(editor.pickInput.value, editor.shown(at(2015)), 'the field now shows 2015');
  assert.equal(state.shown(), 2015);
});

test('a typed value is applied when another year is tapped in the chart', () => {
  const { editor, state, tapChart } = phoneEditor();
  i18n.currentLanguage = 'nl';
  tapChart(2021);
  editor.pickInput.value = '3,3';
  tapChart(2015);
  assert.equal(editor.getValues()[at(2021)], 3.3);
  assert.equal(state.shown(), 2015);
});

test('text that is no number is dropped when another year is tapped', () => {
  const { editor, state, edits, tapEditor } = phoneEditor();
  tapEditor(2021);
  editor.pickInput.value = 'abc';
  tapEditor(2015);
  assert.deepEqual(editor.getValues(), PUBLISHED, 'nothing changed');
  assert.equal(edits.length, 0, 'and nothing was sent');
  assert.equal(editor.pickInput.value, editor.shown(at(2015)));
  assert.equal(state.shown(), 2015);
});

test('leaving the field applies the typed value and lets the year go', () => {
  const { editor, state, tapEditor } = phoneEditor();
  i18n.currentLanguage = 'en';
  state.pin(2012);
  tapEditor(2021);
  editor.pickInput.value = '4.1';
  editor.pickInput.blur();
  assert.equal(editor.getValues()[at(2021)], 4.1);
  assert.equal(state.shown(), 2012, 'back to the pinned year');
});

test('text typed for one parameter is not applied to the next', () => {
  const { editor, tapEditor } = phoneEditor();
  i18n.currentLanguage = 'en';
  tapEditor(2021);
  editor.pickInput.value = '9';
  editor.setData(YEARS, PUBLISHED.map(v => v * 100), 'monthly_rent');
  tapEditor(2015);
  assert.equal(editor.getValues()[at(2021)], PUBLISHED[at(2021)] * 100);
});

test('text left in the field is not written over new data while the editor is hidden', () => {
  const { editor, edits, tapEditor, container } = phoneEditor();
  i18n.currentLanguage = 'en';
  tapEditor(2021);
  editor.pickInput.blur();
  container.box.width = 0;
  const next = PUBLISHED.map((v, i) => (i === at(2021) ? 4.1 : v));
  editor.setData(YEARS, next, 'mortgage_rate', PUBLISHED);
  assert.equal(editor.getValues()[at(2021)], 4.1, 'the new data stands');
  assert.equal(edits.length, 0, 'and no edit was sent');
});

// A touch tablet: the row of fields, no phone field. A tap on the chart keeps
// the keyboard in the row field (its touchend is cancelled), so the editor
// must apply the typed text and let the year go itself.
test('tablet: a row field\'s typed value is applied when a year is tapped in the chart', () => {
  const { editor, state, edits, tapChart } = phoneEditor(1020);
  i18n.currentLanguage = 'en';
  assert.equal(editor.phone, false);
  const field = editor.inputs[at(2021)];
  field.focus();
  assert.equal(state.shown(), 2021, 'the field holds its year');
  field.value = '3.3';
  tapChart(2015);
  assert.equal(editor.getValues()[at(2021)], 3.3, '2021 took the typed value');
  assert.equal(edits.at(-1).finished, true);
  assert.equal(state.shown(), 2015, 'the cards are on the tapped year');
  assert.notEqual(document.activeElement, field, 'the field gave up the keyboard');
});

test('tablet: text that is no number is dropped when a year is tapped in the chart', () => {
  const { editor, state, edits, tapChart } = phoneEditor(1020);
  const field = editor.inputs[at(2018)];
  field.focus();
  field.value = 'abc';
  tapChart(2012);
  assert.deepEqual(editor.getValues(), PUBLISHED, 'nothing changed');
  assert.equal(edits.length, 0, 'and nothing was sent');
  assert.equal(state.shown(), 2012);
});

// A tap on the chart picks the year in the editor but leaves the keyboard
// down: the field may be out of sight. Only a tap in the editor gives the
// field the keyboard.
test('chart: a tap picks the year without the keyboard, and holds no year', () => {
  const { editor, state, held, tapChart } = phoneEditor();
  document.activeElement = null;
  tapChart(2017);
  assert.equal(editor.picked, at(2017), 'the field is on 2017');
  assert.notEqual(document.activeElement, editor.pickInput, 'the field has no keyboard');
  assert.equal(state.shown(), 2017, 'the cards are on the pinned year');
  assert.deepEqual(held.filter(y => y !== null && y !== undefined), [], 'no year held');
  state.unpin();
  assert.equal(state.shown(), 2026, 'unpinned, the cards go back to the latest year');
});

test('editor: a tap on a year gives the field the keyboard', () => {
  const { editor, tapEditor } = phoneEditor();
  document.activeElement = null;
  tapEditor(2019);
  assert.equal(document.activeElement, editor.pickInput);
  assert.equal(editor.picked, at(2019));
});

test('editor: a tap on a year label gives the field the keyboard', () => {
  const { editor } = phoneEditor();
  document.activeElement = null;
  const cell = editor.inputs[at(2014)].parentElement;
  cell.dispatch('click');
  assert.equal(document.activeElement, editor.pickInput);
  assert.equal(editor.picked, at(2014));
});

test('chart: a tap takes the keyboard from the field, its typed value applied', () => {
  const { editor, state, tapEditor, tapChart } = phoneEditor();
  i18n.currentLanguage = 'en';
  document.activeElement = null;
  tapEditor(2021);
  editor.pickInput.value = '3.3';
  tapChart(2015);
  assert.equal(editor.getValues()[at(2021)], 3.3, '2021 took the typed value');
  assert.notEqual(document.activeElement, editor.pickInput, 'the field gave up the keyboard');
  assert.equal(editor.picked, at(2015));
  assert.equal(editor.pickInput.value, editor.shown(at(2015)));
  assert.equal(state.shown(), 2015);
  state.unpin();
  assert.equal(state.shown(), 2026, 'no year left held');
});
