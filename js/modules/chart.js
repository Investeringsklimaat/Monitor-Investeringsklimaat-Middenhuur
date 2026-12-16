// chart.js - Main IRR chart, drawn with ECharts.
//
// The blue IRR line with its points, the red CAPM norm, the grey dashed
// reference, the legend, the line/box toggle and the dot cloud.
//
// The average has one thing of its own here and nothing else: on its tab the
// cloud is drawn around the three types' lines rather than around the one line
// in force, which setCloudBases below is the whole of.

import i18n from '../i18n.js';
import { COLORS, MONO } from './theme.js';
import { watchSize, formatNumber } from './utils.js';
import { shownStanding, shownDiffers } from './shown.js';

// Which view the chart draws: 'line' or 'boxplot'. The page sets it with the
// toggle above the chart.
let view = 'line';

// Stops watching the chart's container for size changes.
let stopWatchingSize = null;

export function setView(value) {
  view = value;
}

export function getView() {
  return view;
}

// The cloud is drawn from a fixed seed so it keeps its shape between renders
// instead of being reshuffled on every update.
const CLOUD_SEED = 20261016;
const CLOUD_LAYERS = 50;
// How far the dots lie from the line, against the cloud as first drawn. Only
// the picture: the line, the norm and every number from the engine are not
// touched by it.
const CLOUD_SCALE = 0.75;

// 0-14% holds every investor type at its defaults, so switching type never
// rescales the axis. Data that runs past it (a hard time-variant edit) widens
// the axis rather than being clipped.
const Y_MAX_BASE = 14;

let chart = null;
let years = [];
let irrValues = [];
let capmValues = [];
let originalIRRData = null;
// What the dot cloud is drawn around. Empty, or not in use, it is the line in
// force; on the average's tab the page hands over the three types' own lines,
// and each gets a cloud of its own, so the tab shows the three types' dots
// together.
let cloudBases = [];
let cloudBasesInUse = false;
// Lines drawn beside the settled defaults, never in place of them: the market
// once events are in force, and the Plan tab's own investment. Same colours and
// styles, at a lower opacity, and without the dot cloud.
let planValues = null;
let eventIrrValues = null;
let eventCapmValues = null;
const SIDE_OPACITY = 0.45;
// The checkbox in the legend. It is there only while there is a line of the
// reader's own to show, it is on until the reader says otherwise, and it holds
// its answer through every recalculation for as long as the page is open.
let customShown = true;
let holdingLegend = false;

// The checkbox, drawn as the legend item's own mark: a box with the line's
// colour inside it, or an empty one, and the line's dot beside it. It is drawn
// in the room one mark has, so the legend keeps its spacing.
const BOX = 'M0,0.75h7.5v7.5h-7.5z M1.1,1.85v5.3h5.3v-5.3z';
const TICK = ' M2.3,3.05h2.9v2.9h-2.9z';
const DOT = ' M9,4.5a1.5,1.5 0 1,0 3,0a1.5,1.5 0 1,0 -3,0';
const CHECKBOX = { on: `path://${BOX}${TICK}${DOT}`, off: `path://${BOX}${DOT}` };
let layers = null;
let renderedView = null;
let highlightedYear = null;

function mulberry32(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The same cloud the Chart.js version generated (generateIRRDistribution):
// `count` layers of the year's fifty, each one a layer spread of up to +/-4
// points weighted into a tent by layer number, plus +/-1 noise and a +/-1.5
// sine wave, offset from the IRR line. The only change is the seeded generator.
// Per-dot size, shape and a small horizontal dodge in pixels are drawn here
// too, so the dots keep their look while their values move.
function buildLayers(yearCount, seed = CLOUD_SEED, count = CLOUD_LAYERS) {
  const rand = mulberry32(seed);
  const n = count;

  return Array.from({ length: n }, (_, i) => {
    const spread = (rand() - 0.5) * 8;
    const size = 4 + rand() * 5;
    const symbol = rand() > 0.7 ? 'diamond' : 'circle';
    const offsets = [];
    const dodge = [];

    for (let index = 0; index < yearCount; index++) {
      const base = spread * (1 - Math.abs(i - n / 2) / (n / 2));
      const noise = (rand() - 0.5) * 2;
      const wave = Math.sin(i * 0.3 + index * 0.2) * 1.5;
      offsets.push(base + noise + wave);
      dodge.push((rand() - 0.5) * 14);
    }

    return { size, symbol, offsets, dodge };
  });
}

// The lines the cloud is drawn around: the three types' own on the average's
// tab, the line in force anywhere else.
function cloudLines() {
  return cloudBasesInUse && cloudBases.length ? cloudBases : [irrValues];
}



// How a year's fifty dots are shared out between the lines: all fifty to one
// line, and as near an equal share as fifty allows between three (17, 17, 16),
// so the average's tab is no denser than a type's.
function cloudShares(lineCount) {
  const each = Math.floor(CLOUD_LAYERS / lineCount);
  const over = CLOUD_LAYERS % lineCount;
  return Array.from({ length: lineCount }, (_, i) => each + (i < over ? 1 : 0));
}

// A layer set per line, each of that line's share and seeded from its own place
// in the list, so the three clouds of the average's tab are three draws rather
// than one cloud copied to three heights. One line takes the whole fifty from
// the first seed, which is the cloud a type's tab has always drawn.
function ensureLayers() {
  const shares = cloudShares(cloudLines().length);
  const stale = !layers
    || layers.length !== shares.length
    || layers[0][0].offsets.length !== years.length
    || shares.some((count, i) => layers[i].length !== count);
  if (stale) {
    layers = shares.map((count, i) => buildLayers(years.length, CLOUD_SEED + i * 7919, count));
  }
  return layers;
}

// samples[yearIndex][dotIndex] — the lines' dots one after another, in the same
// order as the layers flattened, so a dot's place says which layer drew it.
//
// A year one of the lines has no value in has no dots at all: there is no
// average there either, and the dots of the other lines would pass for it.
function cloudSamples() {
  const sets = ensureLayers();
  const lines = cloudLines();
  return years.map((_, y) => {
    const whole = lines.every(values => values && Number.isFinite(values[y]));
    return lines.flatMap((values, b) => sets[b].map(layer =>
      (whole ? values[y] + CLOUD_SCALE * layer.offsets[y] : NaN)));
  });
}

function quantile(sorted, p) {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Box statistics come from the same 50 cloud points, so the boxes describe the
// dots the user just saw instead of a second, unrelated random draw.
function stats(values) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return { min: null, q1: null, med: null, q3: null, max: null };
  return {
    min: s[0],
    q1: quantile(s, 0.25),
    med: quantile(s, 0.5),
    q3: quantile(s, 0.75),
    max: s[s.length - 1]
  };
}

// The dashed reference is the line of the tab in force at its default settings
// and data (on the average's tab the mean of the three types at theirs), handed
// over with every line drawn. It is shown only once an edit has moved the line
// away from it, the rule the Chart.js version used: no line, no legend row, no
// tooltip row before that, all three from here.
// Departs: some year shows a different figure on two decimals, the test the
// cards' grey change against the default uses too (shown.js shownDiffers).
export function referenceDeparts(irr, reference) {
  if (!Array.isArray(reference) || !reference.length || !Array.isArray(irr)) return false;
  return irr.some((val, idx) => Number.isFinite(val) && shownDiffers(val, reference[idx] || 0));
}
function referenceShown() {
  return referenceDeparts(irrValues, originalIRRData);
}

// A side line is drawn only once there is something to draw that is not
// already the default line.
const hasValues = v => Array.isArray(v) && v.some(x => Number.isFinite(x));
const departs = (values, from) => hasValues(values)
  && values.some((v, i) => Number.isFinite(v) && Math.abs(v - (from[i] ?? 0)) > 0.005);

// Nothing is added to the chart until it would say something the default line
// does not: a plan with no changes, or events that miss every holding window,
// draw no line at all.
function planShown() { return departs(planValues, irrValues); }
function eventIrrShown() { return departs(eventIrrValues, irrValues); }
function eventCapmShown() { return customShown && departs(eventCapmValues, capmValues); }

// Events and a plan are both the reader's own doing, so the chart carries one
// line for them, not two: the plan where there is one, since a plan is already
// priced with the market events in force, and the events alone where there is
// not. It keeps the look it has always had in either case — the plan's own
// colour, or the IRR line's colour beside the IRR line.
function customCurve() {
  if (planShown()) return { values: planValues, color: COLORS.plan, opacity: 0.95, width: 2.5 };
  if (eventIrrShown()) {
    return { values: eventIrrValues, color: COLORS.irr, opacity: SIDE_OPACITY, width: 3.5 };
  }
  return null;
}

// What is drawn: the line there is to draw, unless the checkbox says no.
function customIrr() { return customShown ? customCurve() : null; }

function yMax() {
  const lineValues = [
    ...irrValues.filter(v => Number.isFinite(v)),
    ...capmValues.filter(v => Number.isFinite(v)),
    ...(originalIRRData || []).filter(v => Number.isFinite(v)),
    // On the average's tab the cloud is drawn around the three types' own
    // lines, which the axis has to hold too, or their dots would be clipped.
    ...cloudLines().flat().filter(v => Number.isFinite(v))
    // The plan's line and the lines with events are additions. They are clipped
    // by the axis the default lines set rather than rescaling it: the chart the
    // page has always drawn stays where it is.
  ];
  if (!lineValues.length) return Y_MAX_BASE;
  return Math.max(Y_MAX_BASE, Math.ceil(Math.max(...lineValues) * 1.15 / 2) * 2);
}

// A figure of one year for the end labels, in the language's own decimals.
// Rounded as the cards round (shown.js), with a true minus sign.
const fmt = v => (Number.isFinite(v) ? `${formatNumber(v, 2, i18n.getCurrentLanguage())}%` : '');

// The figures of the hovered year, beside the crosshair, each at its own point
// in its line's colour: plain text with a thin white outline, no box. No year,
// no names and no difference: the cards and the bar above say those. Not at the
// latest year, where the end labels already stand.
const FIG_GAP_X = 10;   // px from the point's centre to the figure's near edge
const FIG_GAP_Y = 6;    // px from the point's centre to the figure above or below
// A figure level with its point clears the enlarged hovered IRR dot (symbol 9
// at scale 2 with a 3 px border: radius about 10.5 px) and most of its shadow.
const FIG_GAP_LEVEL = 16;
let figLayer = null;
let figIndex = -1;

function figureLayer() {
  const dom = chart.getDom();
  if (!figLayer || figLayer.parentNode !== dom) {
    figLayer = document.createElement('div');
    figLayer.className = 'chart-figs';
    figLayer.setAttribute('aria-hidden', 'true');
    dom.appendChild(figLayer);
  }
  return figLayer;
}

// The figures at a year: the IRR (in the box view the median) and the CAPM
// norm, and the reference where its line is shown.
function figuresAt(index) {
  if (view === 'boxplot') {
    const samples = cloudSamples()[index];
    return [
      { value: samples && samples.length ? stats(samples).med : NaN, color: COLORS.irr, key: 'irr' },
      { value: capmValues[index], color: COLORS.capm, key: 'capm' }
    ];
  }
  return [
    { value: irrValues[index], color: COLORS.irr, key: 'irr' },
    { value: capmValues[index], color: COLORS.capm, key: 'capm' },
    ...(referenceShown() ? [{ value: originalIRRData[index], color: COLORS.ref, key: 'ref' }] : [])
  ];
}

function drawFigures() {
  if (!chart || typeof chart.getDom !== 'function') return;
  const layer = figureLayer();
  layer.textContent = '';
  if (figIndex < 0 || figIndex >= years.length - 1) return;
  let plot = null;
  try { plot = chart.getModel().getComponent('grid', 0).coordinateSystem.getRect(); } catch (e) { plot = null; }
  if (!plot) return;
  const figs = figuresAt(figIndex).filter(f => Number.isFinite(f.value)).map(f => {
    const [x, y] = chart.convertToPixel({ xAxisIndex: 0, yAxisIndex: 0 }, [figIndex, f.value]);
    const el = document.createElement('span');
    el.className = `chart-fig chart-fig-${f.key}`;
    el.style.color = f.color;
    el.textContent = fmt(f.value);
    layer.appendChild(el);
    return { ...f, x, y, el, w: el.offsetWidth, h: el.offsetHeight };
  }).filter(f => Number.isFinite(f.x) && Number.isFinite(f.y));
  // Highest point first: the highest figure above its point, the lowest below
  // its point, one between them level with its own.
  figs.sort((a, b) => a.y - b.y);
  figs.forEach((f, k) => {
    if (k === 0 && figs.length > 1) f.top = f.y - FIG_GAP_Y - f.h;
    else if (k === figs.length - 1 && figs.length > 1) f.top = f.y + FIG_GAP_Y;
    else f.top = figs.length > 1 ? f.y - f.h / 2 : f.y - FIG_GAP_Y - f.h;
    const level = figs.length > 2 && k > 0 && k < figs.length - 1;
    // To the right of the point, or to the left where the plot ends; in the
    // box view clear of the box's edge; level with a point, clear of its dot.
    const gap = level ? FIG_GAP_LEVEL : (view === 'boxplot' ? FIG_GAP_X + 5 : FIG_GAP_X);
    f.left = f.x + gap + f.w > plot.x + plot.width ? f.x - gap - f.w : f.x + gap;
  });
  // Never one over another: a figure that would touch the one above it moves
  // down until it does not.
  for (let k = 1; k < figs.length; k++) {
    for (let j = 0; j < k; j++) {
      const a = figs[j];
      const b = figs[k];
      const across = a.left < b.left + b.w && b.left < a.left + a.w;
      if (across && b.top < a.top + a.h + 1 && b.top + b.h > a.top) b.top = a.top + a.h + 1;
    }
  }
  figs.forEach(f => {
    f.el.style.left = `${Math.round(f.left)}px`;
    f.el.style.top = `${Math.round(f.top)}px`;
  });
}

function showFigures(index) {
  const next = Number.isInteger(index) && index >= 0 ? index : -1;
  if (next === figIndex && (next < 0 || (figLayer && figLayer.childNodes.length))) return;
  figIndex = next;
  drawFigures();
}

// Soft periods behind the lines: a light tint of the IRR blue where the IRR is
// at or above the norm, of the CAPM orange where it is below, both as shown on
// two decimals (shown.js). Neighbouring years with the same result are one
// period; a year without both values has none. Read from the two lines the
// chart draws, so it follows every change.
const PERIOD_FILL = { above: 'rgba(29, 63, 114, 0.07)', below: 'rgba(196, 98, 58, 0.07)' };
const PERIOD_LABEL = { above: 'IRR above CAPM norm', below: 'IRR below CAPM norm' };

export function periodsOf(irr, capm) {
  const out = [];
  irr.forEach((v, i) => {
    const c = capm[i];
    const st = Number.isFinite(v) && Number.isFinite(c) ? shownStanding(v, c) : null;
    const kind = st === null ? null : (st === 'below' ? 'below' : 'above');
    const last = out[out.length - 1];
    if (kind && last && last.kind === kind && last.end === i - 1) last.end = i;
    else if (kind) out.push({ kind, start: i, end: i });
  });
  return out;
}

// Where a year stands against the norm, for the third card: kind 'above' (the
// IRR as shown is strictly greater than the norm as shown), 'below' (strictly
// smaller), 'equal' (the two figures as shown are the same), or null where a
// value is missing; since, the first year of the unbroken run of years with
// this same kind, when that is an earlier year; first, true when the run begins
// in this year, unless this is the first year with both values (where nothing
// came before to compare). A year where the two are equal, or a year without
// both values, ends a run, so "since" counts from the year after it. The
// periods behind the chart are drawn separately (periodsOf), where an equal
// year is shaded with the years above. Equal or missing: neither line.
export function normStanding(yearList, irr, capm, index) {
  const none = { kind: null, since: null, first: false };
  const v = irr[index];
  const c = capm[index];
  if (!(index >= 0) || !Number.isFinite(v) || !Number.isFinite(c)) return none;
  const kind = shownStanding(v, c);
  if (kind === 'equal') return { kind: 'equal', since: null, first: false };
  const kindAt = i => (Number.isFinite(irr[i]) && Number.isFinite(capm[i]) ? shownStanding(irr[i], capm[i]) : null);
  let start = index;
  while (start > 0 && kindAt(start - 1) === kind) start--;
  if (start < index) return { kind, since: yearList[start], first: false };
  const earlier = irr.slice(0, index).some((x, i) => Number.isFinite(x) && Number.isFinite(capm[i]));
  return { kind, since: null, first: earlier };
}

function periodSeries() {
  const width = chart ? chart.getWidth() : 0;
  const grid = buildGridRight();
  const band = years.length ? Math.max(0, width - plotLeft - grid) / years.length : 0;
  const data = periodsOf(irrValues, capmValues).map(p => {
    const text = i18n.t(PERIOD_LABEL[p.kind]);
    // About 6.1 px a character at 10 px mono, and a little air either side.
    const fits = (p.end - p.start + 1) * band >= text.length * 6.1 + 10;
    return [
      {
        xAxis: p.start - 0.5,
        itemStyle: { color: PERIOD_FILL[p.kind] },
        label: { show: fits, formatter: text }
      },
      { xAxis: p.end + 0.5 }
    ];
  });
  return {
    id: 'periods',
    type: 'line',
    xAxisIndex: 1,
    data: [],
    silent: true,
    z: 0,
    markArea: {
      silent: true,
      animation: false,
      label: { position: 'insideTop', distance: 4, color: '#9ca3af', fontFamily: MONO, fontSize: 10 },
      emphasis: { disabled: true },
      data
    }
  };
}

const buildGridRight = () => (view === 'boxplot' ? 58 : 62);
// Room under the plot for the year labels, and no more: the curve editor's
// years follow right under them.
const GRID_BOTTOM = 24;

// The left: the widest of the axis's figures starts at the chart's left edge,
// which is the left edge of the cards above it, and the plot starts after it.
// Never nearer the edge than PLOT_LEFT_MIN: the curve editor's years stand
// at this plot's, and its own figures need that room left of the first.
const PLOT_LEFT_MIN = 36;
const Y_LABEL_GAP = 8;
const Y_LABEL_SIZE = 11;
const yLabel = v => `${formatNumber(v, 0, i18n.getCurrentLanguage(), { maxDecimals: 2 })}%`;
let measureCtx = null;
function textWidth(text) {
  if (measureCtx === null) {
    try { measureCtx = document.createElement('canvas').getContext('2d') || false; } catch (e) { measureCtx = false; }
  }
  // Without a canvas to measure in: a monospace figure is 0.6 of its size
  if (!measureCtx) return text.length * Y_LABEL_SIZE * 0.6;
  measureCtx.font = `${Y_LABEL_SIZE}px ${MONO}`;
  return measureCtx.measureText(text).width;
}
// Where the plot starts, and the gap the figures keep from it, for the axis
// from min to max in steps of 2.
let plotLeft = PLOT_LEFT_MIN;
function yAxisLeft(min, max) {
  let widest = 0;
  for (let v = min; v <= max + 1e-9; v += 2) widest = Math.max(widest, textWidth(yLabel(v)));
  widest = Math.ceil(widest);
  const left = Math.max(PLOT_LEFT_MIN, widest + Y_LABEL_GAP);
  return { left, margin: left - widest };
}

// Over the chart's top lies the title row (css/cards.css). The legend is drawn
// into that row, centred over the chart as it has always been, where it clears
// what is in the row; where it does not, it goes under the row. The note on
// what the dots or the boxes are comes next, and the plot starts under it.
//
// What comes and goes in the row is given fixed room there (css/cards.css):
// the pinned year a box of one width with a chip or without, and in the box
// view the box readout its most, whatever its figures. The choice is made
// against that room and not against what the row holds at the moment, so it
// depends on the width, the language and the view alone: pinning a year,
// letting it go or hovering another never moves the legend or the plot.
const noteEl = () => document.getElementById('chart-note');
const headEl = () => document.querySelector('.chart-container .chart-head');
const ROW_H = 24;
const LEGEND_CLEAR = 16;
const LEGEND_PAD = 5;
let legendTop = 1;
let contentTop = ROW_H + 2;
function gridTop() {
  const note = noteEl();
  const h = note && note.offsetParent ? note.offsetHeight : 0;
  return contentTop + (h ? h + 12 : 8);
}

// The legend's items as drawn, in the chart's pixels, without its padding.
function legendRect() {
  try {
    const model = chart.getModel().getComponent('legend');
    const legendView = model && chart.getViewOfComponentModel(model);
    if (!legendView) return null;
    const g = legendView.group;
    const r = g.getBoundingRect();
    if (!r || !r.width) return null;
    return { left: g.x + r.x + LEGEND_PAD, right: g.x + r.x + r.width - LEGEND_PAD,
      height: r.height - 2 * LEGEND_PAD };
  } catch (e) {
    return null;
  }
}

// Where the legend, the note and the plot stand, worked out again after every
// drawing and every change of size: the same answer for the same width,
// language and view, whatever year is pinned or hovered.
function placeTop() {
  if (!chart) return;
  const head = headEl();
  const dom = typeof chart.getDom === 'function' ? chart.getDom() : null;
  const box = dom && dom.getBoundingClientRect ? dom.getBoundingClientRect() : null;
  if (!box || !box.width) return;
  let headH = ROW_H;
  let leftEnd = 0;
  let rightStart = box.width;
  if (head && head.offsetParent) {
    const hb = head.getBoundingClientRect();
    headH = Math.max(ROW_H, hb.height);
    for (const el of head.children) {
      if (el.hidden || !el.getClientRects().length) continue;
      const r = el.getBoundingClientRect();
      // Only what stands in the first row; on a phone the readout has a row of its own
      if (r.top - hb.top > ROW_H / 2) continue;
      if (el.classList.contains('box-readout')) {
        // The readout's room, not its text: it is never wider than this
        const room = parseFloat(getComputedStyle(el).maxWidth);
        rightStart = Math.min(rightStart, hb.right - box.left - (Number.isFinite(room) ? room : r.width));
      } else if (r.width) {
        // The title and the pinned year's box, each of a fixed width
        leftEnd = Math.max(leftEnd, r.right - box.left);
      }
    }
  }
  const rect = legendRect();
  const inRow = !rect || (rect.height <= ROW_H - 4
    && rect.left >= leftEnd + LEGEND_CLEAR && rect.right <= rightStart - LEGEND_CLEAR);
  const legendH = rect ? rect.height : 12;
  // The legend's top is that of its padding
  const nextLegendTop = (inRow ? Math.round((ROW_H - legendH) / 2) : Math.round(headH + 4)) - LEGEND_PAD;
  const nextContentTop = inRow ? Math.round(headH + 2) : Math.round(headH + 4 + legendH + 6);
  const note = noteEl();
  if (note) note.style.top = `${nextContentTop}px`;
  if (nextLegendTop === legendTop && nextContentTop === contentTop) return;
  legendTop = nextLegendTop;
  contentTop = nextContentTop;
  chart.setOption({ legend: { top: legendTop }, grid: { top: gridTop() } });
  plotMoved();
}

let noteWatcher = null;
function watchNote() {
  const note = noteEl();
  if (noteWatcher || !note || typeof ResizeObserver !== 'function') return;
  let last = null;
  noteWatcher = new ResizeObserver(() => {
    const top = gridTop();
    if (!chart || top === last) return;
    last = top;
    chart.setOption({ grid: { top } });
    plotMoved();
  });
  noteWatcher.observe(note);
}

// The title row's height changes with what wraps in it (a language, a width,
// the box readout's own row on a phone): watched, so the legend and the plot
// follow. What comes and goes in the row has fixed room there, so a pinned or
// hovered year changes nothing that is read here.
let headWatcher = null;
let headFrame = 0;
function watchHead() {
  const head = headEl();
  if (headWatcher || !head || typeof ResizeObserver !== 'function') return;
  headWatcher = new ResizeObserver(() => {
    if (headFrame) return;
    headFrame = requestAnimationFrame(() => { headFrame = 0; placeTop(); });
  });
  headWatcher.observe(head);
  for (const el of head.children) headWatcher.observe(el);
}

// Every year under the axis where there is room for all of them; ECharts
// thins them out where there is not. Read again on every resize.
const xInterval = () => (chart && chart.getWidth() >= 640 ? 0 : 'auto');

// The year the cards show, in bold under the axis, and the year pinned, as a
// thin line through the chart (js/modules/cards.js sets both).
let shownYear = null;
let pinnedYear = null;

function xLabelFormatter(value) {
  return String(value) === String(shownYear) ? `{b|${value}}` : String(value);
}

// Nothing of its own is drawn: it carries the line at the pinned year.
function pinSeries() {
  return {
    id: 'pin',
    type: 'line',
    data: [],
    silent: true,
    z: 0,
    markLine: {
      silent: true,
      symbol: 'none',
      animation: false,
      label: { show: false },
      lineStyle: { color: 'rgba(17, 24, 39, 0.35)', type: 'solid', width: 1 },
      data: pinnedYear !== null ? [{ xAxis: String(pinnedYear) }] : []
    }
  };
}

// One scatter series per year, so a year's column of dots can be lifted on its
// own. A switch to the box view replaces them: the dots do not morph into boxes.
function cloudSeries(samples) {
  // The layers in the order the samples were taken, so a dot's place in the
  // year finds the layer that drew it whatever each line's share is.
  const flatLayers = ensureLayers().flat();

  return years.map((year, y) => {
    const ranked = samples[y].map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const rank = [];
    ranked.forEach(([, i], r) => { rank[i] = r; });
    const mid = (samples[y].length - 1) / 2;

    return {
      id: `cloud-${year}`,
      name: `IRR Distribution ${year}`,
      type: 'scatter',
      z: 1,
      clip: true,
      silent: false,
      emphasis: { scale: false, itemStyle: { opacity: 0.8 } },
      data: samples[y].map((v, i) => {
        const layer = flatLayers[i];
        const k = mid > 0 ? Math.abs(rank[i] - mid) / mid : 0;
        return {
          value: [y, v],
          symbol: layer.symbol,
          symbolSize: layer.size,
          symbolOffset: [layer.dodge[y], 0],
          // Denser through the middle of the year's range, fading to the tails
          itemStyle: { color: COLORS.irr, opacity: +(0.08 + 0.42 * Math.pow(1 - k, 1.5)).toFixed(3) }
        };
      })
    };
  });
}

// The value at the latest year, beside the line's end; it moves with the line.
function endLabel(color) {
  return {
    show: true,
    distance: 6,
    color,
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: 600,
    formatter: p => fmt(Array.isArray(p.value) ? p.value[1] : p.value)
  };
}

function lineSeries() {
  const refShown = referenceShown();
  const custom = customIrr();

  return [
    {
      id: 'irr',
      name: i18n.t('Expected IRR'),
      type: 'line',
      z: 5,
      data: irrValues,
      symbol: 'circle',
      symbolSize: 9,
      showAllSymbol: true,
      itemStyle: { color: COLORS.irr, borderColor: '#fff', borderWidth: 2, shadowBlur: 4, shadowColor: 'rgba(20, 30, 50, 0.18)' },
      lineStyle: { width: 3.5, color: COLORS.irr, shadowBlur: 12, shadowColor: 'rgba(29, 63, 114, 0.35)' },
      emphasis: { scale: 2, itemStyle: { borderWidth: 3, shadowBlur: 10, shadowColor: 'rgba(29, 63, 114, 0.5)' } },
      endLabel: endLabel(COLORS.irr)
    },
    {
      id: 'capm',
      name: i18n.t('CAPM Norm'),
      type: 'line',
      z: 4,
      data: capmValues,
      symbol: 'circle',
      symbolSize: 7,
      itemStyle: { color: COLORS.capm, borderColor: '#fff', borderWidth: 1.5, shadowBlur: 4, shadowColor: 'rgba(20, 30, 50, 0.18)' },
      lineStyle: { width: 2.5, color: COLORS.capm, shadowBlur: 8, shadowColor: 'rgba(196, 98, 58, 0.22)' },
      emphasis: { scale: 2 },
      endLabel: endLabel(COLORS.capm)
    },
    {
      // Kept in the option even when hidden, so a type switch is a plain merge
      // instead of the line being torn down and rebuilt.
      id: 'ref',
      name: i18n.t('Reference IRR'),
      type: 'line',
      z: 3,
      data: originalIRRData || [],
      // A hollow point per year, white inside, smaller than the main lines'.
      symbol: 'circle',
      symbolSize: 5,
      showAllSymbol: true,
      silent: true,
      lineStyle: { width: 2, type: [6, 5], color: COLORS.ref, opacity: refShown ? 0.95 : 0 },
      itemStyle: { color: '#fff', borderColor: COLORS.ref, borderWidth: 1.5,
        opacity: refShown ? 0.95 : 0 }
    },
    {
      // The DCF as the reader has set it — their plan, or the market events —
      // beside the default line rather than in place of it. The legend's entry
      // for it is the series below, not this one: a legend mark takes the size
      // of its line's own dots, which leaves no room for a checkbox.
      id: 'irr-custom',
      type: 'line',
      z: 6,
      data: (custom && custom.values) || [],
      symbol: 'circle',
      symbolSize: 7,
      itemStyle: { color: custom ? custom.color : COLORS.plan, borderColor: '#fff',
        borderWidth: 1.5, opacity: custom ? 1 : 0 },
      lineStyle: { width: custom ? custom.width : 2.5, color: custom ? custom.color : COLORS.plan,
        opacity: custom ? custom.opacity : 0 },
      emphasis: { scale: 1.4 }
    },
    {
      id: 'capm-custom',
      name: i18n.t('CAPM norm with customized DCF'),
      type: 'line',
      z: 4,
      data: eventCapmValues || [],
      symbol: 'circle',
      symbolSize: 6,
      itemStyle: { color: COLORS.capm, borderColor: '#fff', borderWidth: 1.5,
        opacity: eventCapmShown() ? SIDE_OPACITY : 0 },
      lineStyle: { width: 2.5, color: COLORS.capm, opacity: eventCapmShown() ? SIDE_OPACITY : 0 },
      emphasis: { scale: 1.3 }
    },
    // Nothing is drawn from this: it carries the name the legend shows for the
    // reader's own line, and with no line of its own the legend gives its mark
    // the whole of the room a mark has — the checkbox and the line's dot.
    ...(customCurve() ? [{
      id: 'irr-custom-key',
      name: i18n.t('IRR with customized DCF'),
      type: 'line',
      data: [],
      silent: true
    }] : [])
  ];
}

function boxSeries(samples) {
  return [
    {
      id: 'box',
      name: i18n.t('IRR Distribution'),
      type: 'boxplot',
      z: 2,
      boxWidth: [10, 22],
      itemStyle: { color: 'rgba(29, 63, 114, 0.10)', borderColor: COLORS.irr, borderWidth: 1.5 },
      emphasis: { itemStyle: { color: 'rgba(29, 63, 114, 0.22)', borderWidth: 2 } },
      data: years.map((year, y) => {
        const s = stats(samples[y]);
        return { value: [s.min, s.q1, s.med, s.q3, s.max] };
      })
    },
    {
      id: 'capm',
      name: i18n.t('CAPM Norm'),
      type: 'line',
      z: 4,
      data: capmValues,
      symbol: 'circle',
      symbolSize: 7,
      itemStyle: { color: COLORS.capm, borderColor: '#fff', borderWidth: 1.5, shadowBlur: 4, shadowColor: 'rgba(20, 30, 50, 0.18)' },
      lineStyle: { width: 2.5, color: COLORS.capm, shadowBlur: 8, shadowColor: 'rgba(196, 98, 58, 0.22)' },
      endLabel: endLabel(COLORS.capm)
    }
  ];
}

// The foot of the y axis: 0, or the next even figure under the lowest value
// drawn where one is below zero (−0.3 gives −2, −2.5 gives −4).
export function axisFloor(values) {
  const drawn = (values || []).filter(Number.isFinite);
  if (!drawn.length) return 0;
  return Math.min(0, Math.floor(Math.min(...drawn) / 2) * 2);
}

function buildOption() {
  const isBox = view === 'boxplot';
  const samples = cloudSamples();

  // The axis starts at 0%, or lower, at the next even figure, where a box's
  // whisker, a line or a dot runs below it. A year without dots has no say.
  const yMin = isBox ? axisFloor(samples.flat())
    : axisFloor([...samples.flat(), ...irrValues, ...capmValues,
      ...(referenceShown() ? originalIRRData || [] : [])]);
  const yTop = yMax();
  const axisLeft = yAxisLeft(yMin, yTop);
  plotLeft = axisLeft.left;

  const series = [periodSeries(), ...(isBox ? boxSeries(samples)
    : [...cloudSeries(samples), ...lineSeries()]), pinSeries()];

  const legendData = isBox
    ? [
        { name: i18n.t('IRR Distribution'), icon: 'roundRect' },
        { name: i18n.t('CAPM Norm'), icon: 'circle' }
      ]
    : [
        { name: i18n.t('Expected IRR'), icon: 'circle' },
        { name: i18n.t('CAPM Norm'), icon: 'circle' },
        // A stroke-only path draws nothing in the legend, so the dashed icon is
        // three filled segments instead.
        ...(referenceShown()
          ? [{ name: i18n.t('Reference IRR'), icon: 'path://M0,3h7v2h-7z M10,3h7v2h-7z M20,3h7v2h-7z' }]
          : []),
        // The reader's own line keeps its place in the legend whether it is
        // drawn or not: the checkbox on it is how it is brought back.
        ...(customCurve()
          ? [{ name: i18n.t('IRR with customized DCF'),
               icon: customShown ? CHECKBOX.on : CHECKBOX.off,
               itemStyle: { color: customCurve().color } }]
          : []),
        ...(eventCapmShown()
          ? [{ name: i18n.t('CAPM norm with customized DCF'), icon: 'circle' }] : [])
      ];

  // Which term each item names: the IRR lines and the CAPM norm's.
  legendTerms = legendData.map(item => (/CAPM/.test(item.name) ? 'capm' : 'irr'));

  return {
    // No animation anywhere: a restore, an edit, a type switch, a language
    // or a reload shows the new figures at once, never a line on its way.
    animation: false,
    textStyle: { fontFamily: MONO },
    // Room on the right for the end labels
    grid: { left: plotLeft, right: buildGridRight(), top: gridTop(), bottom: GRID_BOTTOM },
    legend: {
      top: legendTop,
      padding: LEGEND_PAD,
      data: legendData,
      itemWidth: 12,
      itemHeight: 9,
      itemGap: 16,
      textStyle: { fontFamily: MONO, fontSize: 11, color: '#374151' },
      // The legend takes a click only while the checkbox is in it, and only
      // the checkbox acts on one: every item stays drawn (see bindLegend), so
      // the default lines and the cloud are not the legend's to hide.
      selectedMode: !isBox && customCurve() ? 'multiple' : false,
      selected: Object.fromEntries(legendData.map(item => [item.name, true]))
    },
    // The crosshair of the hovered year, without a box of figures: the
    // figures stand at their points (drawFigures) and the four cards above the
    // chart follow the same year.
    tooltip: {
      trigger: 'axis',
      showContent: false,
      axisPointer: {
        type: 'cross',
        lineStyle: { color: 'rgba(17, 24, 39, 0.25)', type: 'dashed' },
        crossStyle: { color: 'rgba(17, 24, 39, 0.18)', type: 'dashed' },
        label: {
          backgroundColor: '#111827',
          fontFamily: MONO,
          fontSize: 11,
          formatter: p => (p.axisDimension === 'y'
            ? `${formatNumber(+p.value, 1, i18n.getCurrentLanguage())}%` : p.value)
        }
      }
    },
    xAxis: [{
      type: 'category',
      data: years.map(String),
      boundaryGap: true,
      axisLine: { lineStyle: { color: '#d1d5db' } },
      axisTick: { show: false },
      axisLabel: { color: '#6b7280', fontFamily: MONO, fontSize: 11, margin: 8,
        // Every year where there is room for it, in both views
        interval: xInterval(),
        formatter: xLabelFormatter,
        rich: { b: { color: '#111827', fontWeight: 700, fontFamily: MONO, fontSize: 11 } } },
      splitLine: { show: true, lineStyle: { color: 'rgba(0, 0, 0, 0.035)' } }
    }, {
      // Hidden, for the periods only: year i at i, so a period's border can lie
      // halfway between two years, which the category axis cannot place.
      type: 'value',
      show: false,
      min: -0.5,
      max: years.length - 0.5,
      axisPointer: { show: false },
      triggerTooltip: false
    }],
    yAxis: {
      type: 'value',
      min: yMin,
      max: yTop,
      interval: 2,
      // onZero off: the hidden value axis of the periods has a zero at 2010,
      // and the y axis would move its ticks there.
      axisLine: { show: false, onZero: false },
      axisTick: { show: false },
      // Right-aligned against the plot, the widest one from the chart's left edge
      axisLabel: { color: '#6b7280', fontFamily: MONO, fontSize: Y_LABEL_SIZE,
        margin: axisLeft.margin, formatter: yLabel },
      splitLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.06)' } }
    },
    series
  };
}

// What the page is told about the year under the pointer: hover and leave for
// a pointer that can hover, click for a click or a tap on a year, unpin for
// Escape on the focused chart.
let yearListener = { hover() {}, leave() {}, click() {}, unpin() {} };
// A touch screen has no hover: a tap pins, and the crosshair it leaves behind
// says nothing about where a pointer is.
const canHover = () => !(window.matchMedia && window.matchMedia('(hover: none)').matches);

export function setYearListener(listener) {
  yearListener = { ...yearListener, ...listener };
}

// Hovering a year lifts that year's column of dots, and tells the page.
function bindAxisPointer() {
  chart.on('updateAxisPointer', event => {
    const info = event.axesInfo && event.axesInfo.find(a => a.axisDim === 'x');
    const year = info ? years[info.value] : null;
    showFigures(info ? Number(info.value) : -1);
    if (canHover()) {
      if (year !== null && year !== undefined) yearListener.hover(year);
      else yearListener.leave();
    }
    if (view === 'boxplot') return;
    if (String(year) === String(highlightedYear)) return;
    if (highlightedYear !== null) {
      chart.dispatchAction({ type: 'downplay', seriesId: `cloud-${highlightedYear}` });
    }
    if (year !== null && year !== undefined) {
      chart.dispatchAction({ type: 'highlight', seriesId: `cloud-${year}` });
    }
    highlightedYear = year;
  });
  const zr = chart.getZr();
  zr.on('globalout', () => {
    if (canHover()) { showFigures(-1); yearListener.leave(); }
  });
  // A click anywhere in a year's column, not only on its dots.
  zr.on('click', e => {
    if (!chart.containPixel('grid', [e.offsetX, e.offsetY])) return;
    const index = chart.convertFromPixel({ xAxisIndex: 0 }, e.offsetX);
    const year = years[Math.round(index)];
    if (year !== undefined) {
      yearListener.click(year);
      // For the explanations: a tap that pinned a year needs no hint (demo.js),
      // and on a phone the editor's field for the year takes the keyboard
      document.dispatchEvent(new CustomEvent('hvYearClick', { detail: { year } }));
      // A tap is a click here at its touchend. The browser's own mouse events
      // for it follow later, where the page has moved to by then (the field
      // scrolled into view) and would take the keyboard from the field.
      if (e.event && e.event.type === 'touchend' && e.event.cancelable) e.event.preventDefault();
    }
  });
}

// The chart with the keyboard: Tab reaches it, Left and Right move the year as
// the pointer would (the crosshair, the figures and the cards follow through
// the same updateAxisPointer path as a hover), Home and End go to the first
// and last year, Enter pins the year as a click does, Escape unpins. The
// keyboard's year is let go when the chart loses focus, as a hover is when the
// pointer leaves.
let keyIndex = -1;

function moveKeyYear(index) {
  if (!chart || !years.length) return;
  keyIndex = Math.max(0, Math.min(years.length - 1, index));
  const x = chart.convertToPixel({ xAxisIndex: 0 }, keyIndex);
  const value = view === 'boxplot' ? null : irrValues[keyIndex];
  const y = Number.isFinite(value) ? chart.convertToPixel({ yAxisIndex: 0 }, value)
    : (chart.getHeight() - GRID_BOTTOM + gridTop()) / 2;
  chart.dispatchAction({ type: 'showTip', x, y });
  // A touch screen's chart does not pass a hover on (canHover); the keyboard
  // is no touch, so it tells the page itself.
  yearListener.hover(years[keyIndex]);
}

function dropKeyYear() {
  if (keyIndex < 0) return;
  keyIndex = -1;
  if (chart) chart.dispatchAction({ type: 'hideTip' });
  showFigures(-1);
  yearListener.leave();
}

// The container outlives a reset's new chart, so it is bound once. The
// tests hand over a stand-in without events, which has nothing to bind.
const keyBound = new WeakSet();
function bindKeys(container) {
  if (keyBound.has(container) || typeof container.addEventListener !== 'function') return;
  keyBound.add(container);
  container.tabIndex = 0;
  container.setAttribute('role', 'group');
  const label = () => container.setAttribute('aria-label', i18n.t('Chart keys'));
  label();
  document.addEventListener('languageChanged', label);
  container.addEventListener('keydown', event => {
    if (!chart || !years.length || event.altKey || event.ctrlKey || event.metaKey) return;
    // The first key starts from the year the cards show.
    const shownAt = years.findIndex(y => String(y) === String(shownYear));
    const at = keyIndex >= 0 ? Math.min(keyIndex, years.length - 1)
      : (shownAt >= 0 ? shownAt : years.length - 1);
    switch (event.key) {
      case 'ArrowLeft': moveKeyYear(at - 1); break;
      case 'ArrowRight': moveKeyYear(at + 1); break;
      case 'Home': moveKeyYear(0); break;
      case 'End': moveKeyYear(years.length - 1); break;
      case 'Enter': yearListener.click(years[at]); break;
      case 'Escape': yearListener.unpin(); break;
      default: return;
    }
    event.preventDefault();
  });
  container.addEventListener('blur', dropKeyYear);
}

// Focus back on the chart, after its pinned year was let go with the keyboard
// on the chip that held it (cards.js): the chip itself is gone.
export function focusChart() {
  if (chart) chart.getDom().focus();
}

// What the chart draws, for the cards: they read the same series.
export function getSeries() {
  return { years: [...years], irr: [...irrValues], capm: [...capmValues], view };
}

// The legend item at a point of the chart, in its pixels, and the term it
// names (the IRR or the CAPM norm), for the explanations (demo.js): the legend
// is drawn on the canvas, so no element of the page stands for an item.
let legendTerms = [];
export function legendItemAt(x, y) {
  if (!chart) return null;
  try {
    const model = chart.getModel().getComponent('legend');
    const legendView = model && chart.getViewOfComponentModel(model);
    if (!legendView || typeof legendView.getContentGroup !== 'function') return null;
    let found = null;
    legendView.getContentGroup().eachChild(child => {
      if (found) return;
      const term = legendTerms[child.__legendDataIndex];
      if (!term) return;
      const rect = child.getBoundingRect().clone();
      rect.applyTransform(child.getComputedTransform());
      if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) {
        found = { term, left: rect.x, top: rect.y, width: rect.width, height: rect.height };
      }
    });
    return found;
  } catch (e) {
    return null;
  }
}

// The box of a year, as the box view draws it.
export function boxStatsAt(index) {
  const samples = cloudSamples()[index];
  return samples ? stats(samples) : null;
}

// Told after every drawing with new figures or a new view.
const changeListeners = [];
export function onChartChange(fn) {
  changeListeners.push(fn);
}
function changed() {
  if (editorYear !== null) applyEditorYear();
  changeListeners.forEach(fn => fn());
  if (figIndex >= 0) drawFigures();
  plotMoved();
  placeTop();
}

// Told when the plot may have moved or changed size without new figures (a
// resize, the note over it changing height), and after every drawing.
const plotListeners = [];
export function onPlotChange(fn) {
  plotListeners.push(fn);
}
function plotMoved() {
  plotListeners.forEach(fn => fn());
}

// The year the cards show (bold under the axis) and the year pinned (a line).
export function setYearMarks(shown, pinned) {
  shownYear = shown;
  pinnedYear = pinned;
  if (!chart) return;
  chart.setOption({
    xAxis: { axisLabel: { formatter: xLabelFormatter } },
    series: [pinSeries()]
  });
}

// Where each year stands, in the window's pixels: the one source for the
// curve editor's years and its guide line (js/modules/curve-editor.js), read
// from the x axis as drawn, so the editor never works out a position itself.
// top: the top of the plot area as drawn, where the guide line ends.
export function yearPositions() {
  if (!chart || !years.length) return null;
  const box = chart.getDom().getBoundingClientRect();
  if (!box.width) return null;
  let xs;
  let top = gridTop();
  try {
    xs = years.map((_, i) => box.left + chart.convertToPixel({ xAxisIndex: 0 }, i));
    const rect = chart.getModel().getComponent('grid', 0).coordinateSystem.getRect();
    if (rect && Number.isFinite(rect.y)) top = rect.y;
  } catch (e) {
    return null;
  }
  if (!xs.every(Number.isFinite)) return null;
  return { xs, top: box.top + top };
}

// The IRR point of a year, in the window's pixels, where it is drawn now.
export function irrPointAt(year) {
  if (!chart) return null;
  const i = years.findIndex(y => String(y) === String(year));
  if (i < 0 || !Number.isFinite(irrValues[i])) return null;
  const box = chart.getDom().getBoundingClientRect();
  let x = null;
  let y = null;
  try {
    const series = chart.getModel().getSeries().find(m => m.id === 'irr');
    const el = series && series.getData().getItemGraphicEl(i);
    if (el && Number.isFinite(el.x) && Number.isFinite(el.y)) { x = el.x; y = el.y; }
  } catch (e) { /* drawn by ECharts' own rules; the figures below are where it ends */ }
  if (x === null) [x, y] = chart.convertToPixel({ xAxisIndex: 0, yAxisIndex: 0 }, [i, irrValues[i]]);
  return { x: box.left + x, y: box.top + y };
}

// The year held in the curve editor: its IRR point lifted, as under the
// crosshair. Kept through every redraw until let go.
let editorYear = null;
let liftedIndex = -1;
function applyEditorYear() {
  if (!chart) return;
  const i = editorYear === null ? -1 : years.findIndex(y => String(y) === String(editorYear));
  if (liftedIndex >= 0 && liftedIndex !== i) {
    chart.dispatchAction({ type: 'downplay', seriesId: 'irr', dataIndex: liftedIndex });
  }
  if (i >= 0 && view === 'line') chart.dispatchAction({ type: 'highlight', seriesId: 'irr', dataIndex: i });
  liftedIndex = i;
}
export function liftYear(year) {
  editorYear = year === undefined ? null : year;
  applyEditorYear();
}

// The checkbox on the reader's own line. ECharts' own idea of a hidden series
// is not used for it: the click is taken as the checkbox being set, the legend
// is put back the way it was, and the line is drawn or not on the next pass.
function bindLegend() {
  chart.on('legendselectchanged', event => {
    if (holdingLegend) return;
    if (event.name === i18n.t('IRR with customized DCF')) customShown = !customShown;
    holdingLegend = true;
    chart.setOption(buildOption(), false);
    holdingLegend = false;
    placeTop();
  });
}

// The year labels and the period labels depend on the width, so a resize
// (a window made narrower, a tablet turned) sets them again.
function handleResize() {
  if (!chart) return;
  chart.resize();
  chart.setOption({
    xAxis: { axisLabel: { interval: xInterval() } },
    series: [periodSeries()]
  });
  if (figIndex >= 0) drawFigures();
  plotMoved();
  placeTop();
}

export function destroyChart() {
  if (chart) {
    chart.dispose();
    chart = null;
  }
  renderedView = null;
  highlightedYear = null;
  if (figLayer) figLayer.remove();
  figLayer = null;
  figIndex = -1;
  keyIndex = -1;
  if (stopWatchingSize) stopWatchingSize();
  stopWatchingSize = null;
}

// Initialize chart. referenceData is the dashed reference (the line of the tab
// in force at its defaults); without it the initial IRR line is used.
export function initializeChart(chartContainer, yearsData, irrData, requiredReturnData, referenceData = null) {
  if (!chartContainer) return null;

  years = [...yearsData];
  irrValues = [...irrData];
  capmValues = [...(requiredReturnData || [])];
  originalIRRData = [...(referenceData && referenceData.length ? referenceData : irrData)];
  layers = null;

  // The container may still hold a disposed instance after a reset.
  const existing = echarts.getInstanceByDom(chartContainer);
  if (existing) existing.dispose();

  chart = echarts.init(chartContainer, null, { renderer: 'canvas' });
  bindAxisPointer();
  bindKeys(chartContainer);
  bindLegend();
  if (stopWatchingSize) stopWatchingSize();
  stopWatchingSize = watchSize(chartContainer, handleResize);

  watchNote();
  watchHead();
  chart.setOption(buildOption(), true);
  renderedView = view;
  changed();
  return chart;
}

// Update chart with new data. main.js fires this twice for one investor-type
// click, so it has to be a merge that lands on the same result both times.
// referenceData, when given, is the dashed reference for the line handed over:
// the two always arrive together, so a type switch never reads the new tab's
// reference against the old tab's line.
export function updateChart(newIRRValues, newRequiredReturnValues, referenceData = null) {
  if (!chart) return;

  irrValues = [...newIRRValues];
  if (newRequiredReturnValues) capmValues = [...newRequiredReturnValues];
  if (referenceData && referenceData.length) originalIRRData = [...referenceData];

  const viewChanged = renderedView !== view;
  highlightedYear = null;

  // A view switch replaces the series, so no dot is left among the boxes; a
  // data change keeps the same series ids and is merged.
  chart.setOption(buildOption(), viewChanged);
  renderedView = view;
  changed();
}

// The Plan tab hands over what it has: its own investment, and the market once
// the events are in force. Either may be null, and the default lines and the
// dot cloud are untouched by both.
export function setSideCurves({ plan = undefined, eventIrr = undefined, eventCapm = undefined } = {}) {
  const clean = v => (Array.isArray(v) && v.length ? v : null);
  const before = JSON.stringify([planValues, eventIrrValues, eventCapmValues]);
  if (plan !== undefined) planValues = clean(plan);
  if (eventIrr !== undefined) eventIrrValues = clean(eventIrr);
  if (eventCapm !== undefined) eventCapmValues = clean(eventCapm);
  if (!chart || before === JSON.stringify([planValues, eventIrrValues, eventCapmValues])) return;
  // A merge keeps the cloud and the default lines exactly where they are; the
  // box view has no side lines to merge into, so it is rebuilt.
  chart.setOption(buildOption(), view === 'boxplot');
  renderedView = view;
  placeTop();
}

export function setPlanCurve(values) {
  setSideCurves({ plan: values });
}

/**
 * The lines the dot cloud is drawn around.
 *
 * values null keeps the ones already held, for a caller that is only turning
 * them on or off; inUse false keeps them and draws the cloud around the line in
 * force, which is what every tab but the average's does.
 */
export function setCloudBases(values, inUse = true) {
  const next = Array.isArray(values) && values.length
    ? values.map(line => [...line])
    : null;
  // What is drawn, not what is held: while the lines are not in use the cloud
  // belongs to the line in force whatever they are, so taking in a fresh set
  // for the average's tab changes no dot and must not redraw. A redraw here
  // would be a rebuild, which undoes the merge the chart has just made, and a
  // type's tab takes in a fresh set on every recalculation.
  const drawn = () => (cloudBasesInUse ? JSON.stringify(cloudBases) : 'the line in force');
  const before = drawn();
  const linesBefore = cloudLines().length;
  if (next) cloudBases = next;
  cloudBasesInUse = Boolean(inUse);
  if (before === drawn()) return;
  // One line more or fewer is one set of cloud series more or fewer, so those
  // are replaced rather than merged and the layers are drawn again for the new
  // number. The same number of lines with new values is merged, as every
  // other change of the figures is.
  const rebuild = cloudLines().length !== linesBefore;
  if (rebuild) {
    layers = null;
    highlightedYear = null;
  }
  if (!chart) return;
  chart.setOption(buildOption(), rebuild);
  renderedView = view;
  changed();
}

// Re-render on a language change so the legend and tooltip pick up the new
// labels. Series names carry the translated text, so this is a full rebuild.
document.addEventListener('languageChanged', () => {
  if (!chart) return;
  highlightedYear = null;
  chart.setOption(buildOption(), true);
  renderedView = view;
  placeTop();
  plotMoved();
});

// The axis's figures are measured in the page's font: once it is in, again.
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    if (!chart) return;
    chart.setOption(buildOption(), false);
    placeTop();
    plotMoved();
  });
}
