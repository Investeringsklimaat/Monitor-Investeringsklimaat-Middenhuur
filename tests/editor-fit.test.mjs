// Where the curve editor's years stand, and what fits between them: the
// chart gives the positions, the editor takes them as they are, and from a
// tablet's width up every year keeps its field and its year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FakeElement } from './helpers.mjs';
import i18n from '../js/i18n.js';
import {
  PHONE_SPACING, FONT_MAX, FONT_MIN, localPositions, spacingOf, isPhone,
  cellWidth, fieldFit, labelStep, keeps, editorPlot,
} from '../js/modules/editor-fit.js';

const { CurveEditor } = await import('../js/modules/curve-editor.js');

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

test('fields that do not fit take a smaller font, and every field stays', () => {
  // Wide: the full font
  assert.deepEqual(fieldFit(70, 30), { width: 42, font: FONT_MAX });
  // Tighter: a smaller font, still every field
  const smaller = fieldFit(36, 40);
  assert.ok(smaller.font < FONT_MAX && smaller.font >= FONT_MIN, `${smaller.font}`);
  // Whatever the spacing, a field never asks for more than it gives, and no
  // field is left out
  for (const band of [28, 30, 34, 40, 50, 80]) {
    for (const widest of [20, 30, 46, 60]) {
      const fit = fieldFit(band, widest);
      assert.ok(fit.width < band, `${band}/${widest}`);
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

// The real editor, in a stand-in box (helpers.mjs), on a page `width` px wide
// whose chart puts its years as chart.js does: the y axis's figures take up to
// 56 px left of the first year, a little more than any value takes, so the
// years stand at least as close as on the page.
const PAGE_PLOT_LEFT = 56;
function editorAt(width, param, values, language = 'en') {
  i18n.currentLanguage = language;
  const { xs, band, boxLeft } = chartYears(width, { plotLeft: PAGE_PLOT_LEFT });
  const container = new FakeElement('div');
  container.box = { left: boxLeft, width: width - 2 * boxLeft };
  const edits = [];
  const editor = new CurveEditor(container, (v, finished) => edits.push({ v, finished }), () => values);
  editor.alignTo(() => ({ xs, top: 0 }));
  editor.setData(YEARS.map(Number), values, param);
  return { editor, xs, band, boxLeft, edits, cells: editor.inputs.map(input => input.parentElement) };
}

// Each parameter's values from its least to its most, with every published
// figure's kind between: the widest any field shows is among them.
const RANGES = {
  mortgage_rate: [0, 15, 3.45, 12.34],
  monthly_rent: [300, 4000, 1234, 999],
  cpb_inflation: [-0.02, 0.15, 0.023, -0.015],
  property_price: [50000, 1500000, 490020, 1234567],
  transfer_tax: [0, 20, 10.4, 2],
};
const spread = param => YEARS.map((_, i) => RANGES[param][i % RANGES[param].length]);

// The width of a field's text at FONT_MAX: the fields are set in a monospace
// type, each figure, point, comma and sign 0.6 of the size wide
const textWidth = text => text.length * FONT_MAX * 0.6;

test('from 701 px every year keeps its field and its year for every parameter', () => {
  for (const width of [...Array.from({ length: 247 }, (_, k) => 701 + 3 * k), 1440]) {
    for (const param of Object.keys(RANGES)) {
      const { editor, band, cells } = editorAt(width, param, spread(param));
      assert.equal(editor.phone, false, `${width} px is no phone`);
      // What fieldFit is asked: the widest figure the fields show
      const widest = Math.max(...YEARS.map((_, i) => textWidth(editor.shown(i))));
      const fit = fieldFit(band, widest);
      assert.ok(fit.font >= FONT_MIN, `${width} px ${param}: font ${fit.font}`);
      assert.ok(widest * fit.font / FONT_MAX <= fit.width - 4,
        `${width} px ${param}: "${editor.shown(0)}" fits its field at ${fit.font}px`);
      assert.ok(fit.width < band, `${width} px ${param}: a field within its year`);
      // And the editor shows them all: no cell, field or year, is left out
      const off = cells.filter(c => c.classList.contains('thin-off')).length;
      assert.equal(off, 0, `${width} px ${param}: ${off} years without their field`);
      cells.forEach((c, i) => assert.ok(parseFloat(c.style.width) < band, `${width} px ${param} ${YEARS[i]}`));
    }
  }
  i18n.currentLanguage = 'nl';
});

// The editor has no x of its own: its points and its fields stand at the
// chart's years, moved into its own box, and follow the chart when it moves.
test('the editor takes its x from the chart, and follows it', () => {
  for (const width of [701, 768, 1024, 1440]) {
    const { editor, xs, boxLeft, cells } = editorAt(width, 'mortgage_rate', spread('mortgage_rate'));
    const local = xs.map(x => x - boxLeft);
    assert.deepEqual(editor.xs, local, `${width} px: the chart's years`);
    cells.forEach((c, i) => assert.equal(parseFloat(c.style.left), local[i], `${width} px: field ${YEARS[i]}`));
    const edit = editor.option().series.find(x => x.id === 'edit');
    edit.data.forEach((d, i) => assert.equal(d.value[0], local[i], `${width} px: point ${YEARS[i]}`));
    // The chart moves its years (a wider axis label): the editor follows
    const moved = xs.map(x => x + 7);
    editor.alignTo(() => ({ xs: moved, top: 0 }));
    assert.deepEqual(editor.xs, moved.map(x => x - boxLeft));
    cells.forEach((c, i) => assert.equal(parseFloat(c.style.left), moved[i] - boxLeft));
    // Every field within its own year: none reaches the next, so the row never
    // needs more width than the chart's
    for (let i = 1; i < cells.length; i++) {
      const gap = editor.xs[i] - editor.xs[i - 1];
      assert.ok(parseFloat(cells[i].style.width) < gap, `${width} px ${YEARS[i]}`);
    }
  }
  i18n.currentLanguage = 'nl';
});

// The sale price in the editor counts in thousands of euros: 490,020 shows as
// "490", typed 490 is 490,000, in both languages; the rent keeps its euros.
test('the sale price is shown and typed in thousands of euros', () => {
  const price = [490020, 1234567, 312500, 50000, 1500000, ...Array(12).fill(400000)];
  for (const [language, big, half, typedHalf] of [['en', '1,235', '312.5', '495.5'], ['nl', '1.235', '312,5', '495,5']]) {
    const { editor, edits } = editorAt(1024, 'property_price', price, language);
    assert.equal(editor.shown(0), '490', `${language}: 490,020 shows as 490`);
    assert.equal(editor.shown(1), big, `${language}: 1,234,567 in thousands, grouped`);
    assert.equal(editor.shown(0, true), '490', `${language}: the same while typed in`);
    assert.equal(editor.inputs[0].value, '490', `${language}: the field's own text`);
    assert.equal(editor.shown(2), '313', `${language}: a published value in whole thousands`);
    // Typed in a row field: 490 is no edit (the text it showed)
    editor.applyTyped(0, '490', () => {});
    assert.equal(editor.getValues()[0], 490020, 'the text as shown changes nothing');
    assert.equal(edits.length, 0);
    // 495 is 495,000; 495.5 is 495,500; both kept as typed
    editor.applyTyped(0, '495', () => {});
    assert.equal(editor.getValues()[0], 495000, `${language}: typed 495`);
    editor.applyTyped(5, typedHalf, () => {});
    assert.equal(editor.getValues()[5], 495500, `${language}: typed ${typedHalf}`);
    assert.equal(editor.shown(5), typedHalf, `${language}: an edited value with its decimals`);
    // And back the way it came: the edit as the engine gets it, in euros
    assert.deepEqual(editor.edits(), { years: [2010, 2015], values: [495000, 495500] });
    // The editor's range is the price's, in thousands: 2,000 is the most
    editor.applyTyped(6, '2000', () => {});
    assert.equal(editor.getValues()[6], 1500000);
    // A figure in thousands with three decimals is whole euros, exactly
    editor.applyTyped(8, language === 'en' ? '50.035' : '50,035', () => {});
    assert.equal(editor.getValues()[8], 50035, `${language}: typed 50.035 thousand`);
    for (const k of [50035, 123457, 987653, 1499999]) {
      const typed = (k / 1000).toFixed(3);
      editor.applyTyped(9, language === 'en' ? typed : typed.replace('.', ','), () => {});
      assert.equal(editor.getValues()[9], k, `${language}: ${typed} thousand is ${k} euros`);
    }
    // Whole euros typed out of habit are taken as euros, not clamped
    editor.applyTyped(10, '490000', () => {});
    assert.equal(editor.getValues()[10], 490000, `${language}: 490000 typed in euros`);
    // A value made by a drag, in steps of 500 euros, shows its half thousand
    editor.set(7, 312500);
    assert.equal(editor.shown(7), half);
    // The y axis's figures in thousands too
    const fmt = editor.option().yAxis.axisLabel.formatter;
    assert.equal(fmt(490), '490');
  }
  // The rent keeps whole euros
  const { editor } = editorAt(1024, 'monthly_rent', spread('monthly_rent'), 'en');
  assert.equal(editor.shown(2), '1,234');
  editor.applyTyped(2, '1300', () => {});
  assert.equal(editor.getValues()[2], 1300);
  i18n.currentLanguage = 'nl';
});

test('the sale price tab names its unit in thousands of euros, in both languages', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const tab = html.match(/<button[^>]*data-param="property_price"[^>]*>([\s\S]*?)<\/button>/)[1];
  const keys = [...tab.matchAll(/data-i18n="([^"]+)"/g)].map(m => m[1]);
  const label = language => { i18n.currentLanguage = language; return keys.map(k => i18n.t(k)).join(' '); };
  assert.equal(label('en'), 'Average sale price (€ ×1,000)');
  assert.equal(label('nl'), 'Gemiddelde verkoopprijs (€ ×1.000)');
  i18n.currentLanguage = 'nl';
});

test('the phone hint is given in both languages', () => {
  const i18n = readFileSync(new URL('../js/i18n.js', import.meta.url), 'utf8');
  assert.match(i18n, /'Editor hint phone': 'Tap a year and type a value\.'/);
  assert.match(i18n, /'Editor hint phone': 'Tik op een jaar en typ een waarde\.'/);
});
