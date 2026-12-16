// Where the curve editor's years stand, and what fits between them: the
// chart gives the positions, the editor takes them as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  PHONE_SPACING, FONT_MAX, FONT_MIN, localPositions, spacingOf, isPhone,
  cellWidth, fieldFit, labelStep, keeps, editorPlot,
} from '../js/modules/editor-fit.js';

const COUNT = 17;

// The chart's years in the window's x, as ECharts draws a category axis of
// `count` bands between the plot's left and right (boundaryGap)
function chartYears(width, { pad = width > 700 ? 16 : 10, plotLeft = 36, gridRight = 62 } = {}) {
  const left = pad + plotLeft;
  const right = width - pad - gridRight;
  const band = (right - left) / COUNT;
  return { xs: Array.from({ length: COUNT }, (_, i) => left + band * (i + 0.5)), band, boxLeft: pad };
}

// Both drawn by ECharts itself (server-side, without a window): a chart with
// a year axis at the page chart's insets, and the editor's plot at the same
// width. Each year the editor draws at the x it took from the chart
// (localPositions) must land, in the editor's own pixels and back in the
// window's, on the chart's year. ECharts runs in a process of its own: the
// other tests give this one a stand-in document, which ECharts would take for
// a browser's.
const YEARS = Array.from({ length: COUNT }, (_, i) => String(2010 + i));
const DRAW = `
(async () => {
  const echarts = require(process.argv[1]);
  const { localPositions, editorPlot } = await import(process.argv[2]);
  const { width, insets, boxLefts, years } = JSON.parse(process.argv[3]);
  const drawn = option => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height: 200 });
    chart.setOption({ animation: false, ...option });
    return chart;
  };
  const page = drawn({
    grid: insets,
    xAxis: { type: 'category', data: years },
    yAxis: { type: 'value' },
    series: [{ type: 'line', data: years.map((_, i) => i) }],
  });
  const editor = drawn({ ...editorPlot(width), yAxis: { type: 'value', min: 0, max: 1 },
    series: [{ type: 'line', data: [] }] });
  const out = boxLefts.map(boxLeft => {
    const xs = years.map((_, i) => boxLeft + page.convertToPixel({ xAxisIndex: 0 }, i));
    const local = localPositions(xs, boxLeft);
    return { xs, drawn: local.map(x => boxLeft + editor.convertToPixel('grid', [x, 0.5])[0]) };
  });
  page.dispose();
  editor.dispose();
  process.stdout.write(JSON.stringify(out));
})();
`;

function drawBoth(width, insets, boxLefts) {
  const run = spawnSync(process.execPath, ['-e', DRAW,
    fileURLToPath(new URL('../vendor/echarts/echarts.min.js', import.meta.url)),
    new URL('../js/modules/editor-fit.js', import.meta.url).href,
    JSON.stringify({ width, insets, boxLefts, years: YEARS })], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

test('the editor positions are exactly the chart positions', () => {
  for (const width of [375, 768, 1440, 1920]) {
    for (const insets of [{ left: 46, right: 72 }, { left: 30, right: 90 }]) {
      for (const { xs, drawn } of drawBoth(width, insets, [0, 10, 16.5])) {
        drawn.forEach((x, i) => assert.ok(Math.abs(x - xs[i]) < 1e-6,
          `${width} px, insets ${insets.left}/${insets.right}, year ${YEARS[i]}: ${x} vs ${xs[i]}`));
      }
    }
  }
  assert.equal(localPositions(null, 0), null);
  assert.equal(localPositions([1, NaN], 0), null);
  assert.equal(localPositions([1, 2], NaN), null);
});

test('phone mode is decided by the year spacing alone', () => {
  assert.equal(PHONE_SPACING, 28);
  assert.equal(isPhone(27.9), true);
  assert.equal(isPhone(28), false);
  assert.equal(isPhone(Infinity), false, 'one year');
  assert.equal(isPhone(spacingOf(chartYears(375).xs)), true, '375 px is a phone');
  for (const width of [768, 900, 1024, 1280, 1440, 1920]) {
    assert.equal(isPhone(spacingOf(chartYears(width).xs)), false, `${width} px`);
  }
  assert.equal(spacingOf([0, 30, 50, 90]), 20, 'the least gap');
  assert.equal(spacingOf([5]), Infinity);
});

test('a value field never reaches into its neighbour', () => {
  assert.equal(cellWidth(80), 42, 'wide bands keep the full field');
  for (const band of [22, 27.3, 34.4, 41]) assert.ok(cellWidth(band) < band, `${band}`);
  assert.equal(cellWidth(NaN), 42);
});

test('fields that do not fit take a smaller font, then every other one shows', () => {
  // Wide: the full font, every field
  assert.deepEqual(fieldFit(70, 30), { step: 1, width: 42, font: FONT_MAX });
  // Tighter: a smaller font, still every field
  const smaller = fieldFit(36, 40);
  assert.equal(smaller.step, 1);
  assert.ok(smaller.font < FONT_MAX && smaller.font >= FONT_MIN, `${smaller.font}`);
  // Too tight even at the least font: every other field, twice the room
  const thinned = fieldFit(29, 46);
  assert.equal(thinned.step, 2);
  assert.ok(thinned.width < 2 * 29 && thinned.width <= 42);
  // Whatever the spacing, the fields shown never ask for more than it gives
  for (const band of [28, 30, 34, 40, 50, 80]) {
    for (const widest of [20, 30, 46, 60]) {
      const fit = fieldFit(band, widest);
      assert.ok(fit.width < band * fit.step, `${band}/${widest}`);
      assert.ok(fit.font >= FONT_MIN && fit.font <= FONT_MAX);
    }
  }
});

test('labels are thinned to what fits, the first year always kept', () => {
  assert.equal(labelStep(15, 21), 2, "a phone's years, every other");
  assert.equal(labelStep(40, 21), 1);
  assert.equal(labelStep(0, 21), 1);
  assert.deepEqual([0, 1, 2, 3, 16].map(i => keeps(i, 2)), [true, false, true, false, true]);
  assert.ok(keeps(5, 1));
});

// The page: the editor reads the chart's positions and computes none of its
// own; the minimum width and the sideways scroll are gone.
test('the editor takes its x from the chart and never scrolls', () => {
  const css = readFileSync(new URL('../css/curve-editor.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../js/modules/curve-editor.js', import.meta.url), 'utf8');
  const chart = readFileSync(new URL('../js/modules/chart.js', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /min-width:\s*\d{3}px/);
  assert.doesNotMatch(css, /#vertical-sliders-container\s*\{[^}]*overflow-x:\s*auto/);
  assert.doesNotMatch(css, /#vertical-sliders-container\s*\{\s*margin/);
  assert.doesNotMatch(js, /EDITOR_MIN_WIDTH|minWidth|scrollLeft|boundaryGap/);
  // Its plot frame is editorPlot's, tested above; the years' x come from the chart
  assert.match(js, /\.\.\.editorPlot\(this\.chart\.getWidth\(\)\)/);
  assert.match(js, /localPositions\(at\.xs, box\.left\)/);
  assert.match(chart, /export function yearPositions\(\)/);
  assert.match(chart, /convertToPixel\(\{ xAxisIndex: 0 \}, i\)/);
  assert.match(main, /editor\.alignTo\(yearPositions\)/);
  assert.match(main, /onPlotChange\(\(\) => editor\.align\(\)\)/);
});

test('the phone hint is given in both languages', () => {
  const i18n = readFileSync(new URL('../js/i18n.js', import.meta.url), 'utf8');
  assert.match(i18n, /'Editor hint phone': 'Tap a year and type a value\.'/);
  assert.match(i18n, /'Editor hint phone': 'Tik op een jaar en typ een waarde\.'/);
});
