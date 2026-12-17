// The curve editor inside a group that is hidden. On a phone a closed group is
// display: none, so the editor has no width while Investor or DCF model is
// open. It must then neither measure nor draw: its years' x, its phone mode
// (and so the phone hint) and its drawing stay as they were, whatever asks it
// to redraw meanwhile (a new type, a language, a setting, the chart rebuilt).
// When its group is shown again it draws once, from the state it holds by
// then: told directly when Market is opened, and by its size watcher when its
// width comes back from zero, also at the very width it had before (B3).
//
// The real CurveEditor is built in a stand-in box whose width the test sets
// (helpers.mjs); the chart's year positions are those of a page of the given
// width. Its size watcher is driven through a stand-in ResizeObserver, and its
// drawings are counted on its own chart. "node --test tests/" runs every test
// file in one process, so the stand-ins are put in place only while an editor
// is built and kept apart per editor.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';
import { watchSize } from '../js/modules/utils.js';

const { CurveEditor } = await import('../js/modules/curve-editor.js');

// Runs build() with a stand-in ResizeObserver and the document's listeners
// caught, and gives what it built with sizeChanged() (a change of size
// reported to the observers made, as the browser does after the layout) and
// emit(type) (a page event, a change of language, sent to the listeners made)
function caught(build) {
  const observers = [];
  const listeners = {};
  const saved = [globalThis.ResizeObserver, document.addEventListener];
  globalThis.ResizeObserver = class {
    constructor(fn) { this.fn = fn; observers.push(this); }
    observe() {}
    disconnect() { observers.splice(observers.indexOf(this), 1); }
  };
  document.addEventListener = (type, fn) => { (listeners[type] ||= []).push(fn); };
  try {
    return { ...build(),
      sizeChanged: () => observers.slice().forEach(o => o.fn([])),
      emit: type => (listeners[type] || []).forEach(fn => fn({ type })) };
  } finally {
    [globalThis.ResizeObserver, document.addEventListener] = saved;
  }
}

const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
const PUBLISHED = YEARS.map((_, i) => +(2 + i * 0.1).toFixed(2));
const at = year => YEARS.indexOf(year);

// An editor on a page `width` px wide: its box from 10 px to 10 px short of
// the right edge, the chart's years spread over the same width as chart.js
// spreads them. page.width can be changed; hide() and show() give the box no
// width and its width back, as closing and opening Market does on a phone.
function editorOn(width) {
  return caught(() => build(width));
}

function build(width) {
  const page = { width };
  const container = new FakeElement('div');
  const show = () => { container.box = { left: 10, width: page.width - 20 }; };
  const hide = () => { container.box = { left: 10, width: 0 }; };
  show();
  const modes = [];
  const editor = new CurveEditor(container, () => {}, null, phone => modes.push(phone));
  // The chart is not in the group: its years stay where they are while the
  // editor is hidden
  const positions = () => {
    const band = (page.width - 20 - 36 - 62) / YEARS.length;
    return { xs: YEARS.map((_, i) => 46 + band * (i + 0.5)), top: 0 };
  };
  editor.alignTo(positions);
  editor.setData(YEARS, PUBLISHED, 'mortgage_rate', PUBLISHED);
  // Every option the editor's own chart is given
  const drawn = [];
  const setOption = editor.chart.setOption;
  editor.chart.setOption = (option, ...rest) => { drawn.push(option); return setOption(option, ...rest); };
  return { editor, container, modes, page, show, hide, positions, drawn };
}

const editSeries = option => option.series.find(s => s.id === 'edit');

test('hidden at 375 px, the editor measures and draws nothing, whatever asks it to', () => {
  const { editor, modes, hide, drawn, sizeChanged, emit } = editorOn(375);
  assert.equal(editor.phone, true, 'a phone at 375 px');
  assert.deepEqual(modes, [true]);
  const xs = [...editor.xs];
  const count = drawn.length;

  hide();
  sizeChanged();
  editor.align();
  editor.draw(true);
  emit('languageChanged');
  editor.setCurrentYear(2015);
  editor.setValues(PUBLISHED.map(v => v + 1));
  editor.setData(YEARS, PUBLISHED.map(v => v + 1), 'mortgage_rate', PUBLISHED);

  assert.equal(drawn.length, count, 'nothing drawn while hidden');
  assert.deepEqual(editor.xs, xs, 'its years kept');
  assert.equal(editor.phone, true, 'still a phone, so the hint stays the phone hint');
  assert.deepEqual(modes, [true], 'no change of mode reported');
  assert.equal(editor.row.hidden, false, 'the row of years not taken away');
  assert.equal(editor.pointAt(2015), null, 'no point to guide from while hidden');
});

test('shown again at the same width, the size watcher has it draw once, from the state it holds', () => {
  const { editor, modes, hide, show, drawn, sizeChanged } = editorOn(375);
  const xs = [...editor.xs];
  hide();
  sizeChanged();
  editor.align();
  editor.setCurrentYear(2015);
  editor.setData(YEARS, PUBLISHED.map(v => v + 1), 'mortgage_rate', PUBLISHED);
  const count = drawn.length;

  show();
  sizeChanged();
  assert.equal(drawn.length, count + 1, 'drawn once');
  const edit = editSeries(drawn.at(-1));
  assert.equal(edit.data.length, 17, 'every year drawn');
  assert.deepEqual(edit.data.map(d => d.value[0]), xs, "at the chart's years");
  assert.equal(edit.data[at(2015)].symbolSize, 12, 'the year set while hidden is marked');
  assert.equal(edit.data[0].value[1], PUBLISHED[0] + 1, 'the values given while hidden are drawn');
  assert.equal(editor.phone, true);
  assert.deepEqual(modes, [true]);
  assert.equal(editor.row.hidden, false);

  // Market's own call (openGroup) right after finds nothing left to do
  editor.refresh();
  assert.equal(drawn.length, count + 1, 'not drawn a second time');
});

test('opening Market draws it at once, before any size watcher reports', () => {
  const { editor, hide, show, drawn, sizeChanged } = editorOn(480);
  assert.equal(editor.phone, true, 'a phone at 480 px');
  hide();
  editor.align();
  editor.draw(true);
  const count = drawn.length;
  show();
  editor.refresh();
  assert.equal(drawn.length, count + 1);
  assert.equal(editSeries(drawn.at(-1)).data.length, 17);
  assert.equal(editor.phone, true);
  // The size watcher's report that follows draws nothing more
  sizeChanged();
  assert.equal(drawn.length, count + 1);
});

test('nothing asked of it while hidden: shown again, nothing is drawn again', () => {
  const { editor, hide, show, drawn, sizeChanged } = editorOn(375);
  const count = drawn.length;
  hide();
  sizeChanged();
  show();
  sizeChanged();
  editor.refresh();
  assert.equal(drawn.length, count);
});

test('shown again at another width, the editor takes that width\'s mode and years', () => {
  const { editor, modes, page, hide, show, positions, drawn, sizeChanged } = editorOn(375);
  hide();
  editor.align();
  page.width = 1020;
  show();
  sizeChanged();
  assert.equal(editor.phone, false, 'a wide page: the row of fields');
  assert.deepEqual(modes, [true, false]);
  const edit = editSeries(drawn.at(-1));
  const box = 10;
  assert.deepEqual(edit.data.map(d => d.value[0]), positions().xs.map(x => x - box));
});

test('the size watcher reports a return from no width, also to the old size', () => {
  const el = { clientWidth: 355, clientHeight: 160 };
  let runs = 0;
  const { stop, sizeChanged } = caught(() => ({ stop: watchSize(el, () => { runs += 1; }) }));
  sizeChanged();
  assert.equal(runs, 0, 'no change');
  Object.assign(el, { clientWidth: 0, clientHeight: 0 });
  sizeChanged();
  assert.equal(runs, 0, 'hidden: nothing to measure');
  Object.assign(el, { clientWidth: 355, clientHeight: 160 });
  sizeChanged();
  assert.equal(runs, 1, 'shown again at the same size');
  sizeChanged();
  assert.equal(runs, 1);
  stop();
});

test('opening a group tells whoever listens, once the group is shown', async () => {
  const groups = await import('../js/modules/input-groups.js');
  const heard = [];
  groups.onGroupOpen(name => heard.push(name));
  groups.openGroup('investor');
  groups.openGroup('market');
  groups.openGroup('nonsense');
  assert.deepEqual(heard, ['investor', 'market']);
});
