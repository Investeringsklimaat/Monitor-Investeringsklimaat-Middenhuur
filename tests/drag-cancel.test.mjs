// A drag still going on when the editor is to show another parameter (a
// second pointer taps another parameter tab while the first one drags) is
// thrown away, as on the live site: the dragged series goes back to the
// values it had when its point was pressed, and the pointer's further moves
// and its release change nothing, of either series.
//
// The real CurveEditor is built in a stand-in box (helpers.mjs); its chart's
// grid maps x one to one and y as 100 minus the value, and a finger's drag is
// sent to its zrender as the chart sends it.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';

const { CurveEditor } = await import('../js/modules/curve-editor.js');

const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
const RATES = YEARS.map((_, i) => +(2 + i * 0.1).toFixed(2));
const PRICES = YEARS.map((_, i) => 3000 + i * 100);

function editor() {
  const container = new FakeElement('div');
  container.box = { left: 10, width: 1180 };
  const written = [];
  const ed = new CurveEditor(container, (values, finished) => written.push({ values, finished }));
  const band = (1200 - 20 - 36 - 62) / YEARS.length;
  ed.alignTo(() => ({ xs: YEARS.map((_, i) => 46 + band * (i + 0.5)), top: 0 }));
  ed.setData(YEARS, RATES, 'mortgage_rate', RATES);
  ed.chart.containPixel = () => true;
  ed.chart.convertFromPixel = (_, [x, y]) => [x, 100 - y];
  return { ed, written, zr: ed.chart.getZr() };
}

// Where a year's point is drawn
function point(ed, i) {
  return [ed.xs[i], ed.chart.convertToPixel('grid', [ed.xs[i], ed.display(ed.values[i])])[1]];
}

test('a drag going on when another parameter is shown is put back, and its pointer changes nothing more', () => {
  const { ed, written, zr } = editor();
  assert.equal(ed.phone, false, 'points can be dragged at this width');
  const i = YEARS.indexOf(2026);
  const [x, y] = point(ed, i);

  zr.fire('mousedown', { offsetX: x, offsetY: y, event: { zrByTouch: true } });
  zr.fire('mousemove', { offsetX: x, offsetY: y - 10 });
  zr.fire('mousemove', { offsetX: x, offsetY: y - 20 });
  assert.ok(ed.values[i] > RATES[i], 'the drag moved 2026 up');
  assert.ok(written.length > 0 && written.every(w => w.finished === false), 'each step written as a step');

  written.length = 0;
  assert.equal(ed.cancelDrag(), true);
  assert.deepEqual(ed.values, RATES, 'the series is back where it was at the press');
  assert.deepEqual(written, [{ values: RATES, finished: true }], 'written back once, as a finished edit');

  written.length = 0;
  ed.setData(YEARS, PRICES, 'avg_sale_price', PRICES);
  zr.fire('mousemove', { offsetX: x, offsetY: y - 30 });
  zr.fire('mouseup', {});
  assert.deepEqual(written, [], 'the pointer\'s further moves and release write nothing');
  assert.deepEqual(ed.values, PRICES, 'the new series as given');
  assert.equal(ed.drag, null);
});

test('with no drag going on, putting a drag back does nothing', () => {
  const { ed, written } = editor();
  assert.equal(ed.cancelDrag(), false);
  assert.deepEqual(written, []);
  assert.deepEqual(ed.values, RATES);
});

test('a press that has not moved yet is let go without a write', () => {
  const { ed, written, zr } = editor();
  const [x, y] = point(ed, 3);
  zr.fire('mousedown', { offsetX: x, offsetY: y, event: { zrByTouch: true } });
  assert.equal(ed.cancelDrag(), true);
  assert.deepEqual(written, []);
  assert.equal(ed.drag, null);
});
