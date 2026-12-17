// Where the years stand across the chart, the editor and the guide
// (js/modules/timeline-frame.js): worked out from the frame's width, the view
// and the y axis's range, never read back from a drawing.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';

const tf = await import('../js/modules/timeline-frame.js');

test('each year in the middle of its band, between the y labels and the right gutter', () => {
  const l = tf.timelineLayout({ width: 1000, count: 17, view: 'line', yMin: -2, yMax: 14 });
  assert.equal(l.right, 62, 'the line view keeps room for its end labels');
  assert.ok(l.left >= tf.PLOT_LEFT_MIN);
  assert.equal(l.band, (1000 - l.left - 62) / 17);
  l.xs.forEach((x, i) => assert.equal(x, l.left + l.band * (i + 0.5)));
  const box = tf.timelineLayout({ width: 1000, count: 17, view: 'boxplot', yMin: -2, yMax: 14 });
  assert.equal(box.right, 58, 'the box view');
  assert.equal(box.left, l.left, 'the left depends on the y axis alone');
});

test('the left gutter: the widest y figure and 8 px, never under 36 px', () => {
  const narrow = tf.yLabelRoom(0, 8);
  assert.equal(narrow.left, 36, '"8%" is narrow: the least room');
  assert.ok(narrow.margin >= tf.Y_LABEL_GAP, 'the figures stand at least 8 px from the plot');
  const wide = tf.yLabelRoom(-100, 100);
  assert.ok(wide.left > 36, '"−100%" needs more than the least room');
  assert.equal(wide.margin, tf.Y_LABEL_GAP, 'then the widest figure starts at the left edge, 8 px from the plot');
});

test('the frame gives the years in the window, and nothing while hidden or not yet drawn', () => {
  const el = new FakeElement('div');
  el.box = { left: 20, width: 800 };
  const frame = tf.createTimelineFrame(el);
  assert.equal(frame.positions(), null, 'no drawing yet');
  let told = 0;
  frame.onLayout(() => told++);
  frame.drawn({ count: 17, view: 'line', yMin: 0, yMax: 10, top: 60 });
  assert.equal(told, 1);
  const p = frame.positions();
  const l = tf.timelineLayout({ width: 800, count: 17, view: 'line', yMin: 0, yMax: 10 });
  assert.deepEqual(p.xs, l.xs.map(x => 20 + x));
  assert.equal(p.top, 60);
  el.box = { left: 20, width: 0 };
  assert.equal(frame.positions(), null, 'hidden: no width, no positions');
});
