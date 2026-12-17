// cards.js - The four cards above the main chart, and the slim bar that stands
// in for them once they are scrolled away.
//
// Every figure is read from the results (results.js), the ones the chart is
// drawn from, for the one year the page's year focus says (year-state.js):
// the latest year, the year under the pointer, the year pinned, or the year
// held in the curve editor. The fourth card's three types are the lines the
// Data tab and the average's dot cloud are drawn from; on a type's own tab
// that type's row is the chart's line. The cards hold the results the page
// last handed them, the ones the chart draws (updateCards): a new year in the
// focus is read from those, never from results worked out anew, so in a drag
// the cards and the chart change together, when the page hands both the new
// results.

import i18n, { CARDS_TEXT } from '../i18n.js';
import { normStanding, focusChart } from './chart.js';
import * as pageState from './page-state.js';
import { round2, shownDiff, shownDiffers } from './shown.js';
import { termNodes } from './demo.js';
import { pinChip, plainChip } from './year-chip.js';

const TYPES = ['institutional', 'private', 'foreign'];

let page = null;          // what main.js hands over
let results = null;       // the results the chart draws, as last handed over
let root = null;
let bar = null;
let els = {};
let state = null;

const lang = () => (i18n.getCurrentLanguage() === 'nl' ? 'nl' : 'en');
const text = () => CARDS_TEXT[lang()];
const locale = () => (lang() === 'nl' ? 'nl-NL' : 'en-GB');
const MINUS = '−';

// Two decimals in the language's own way, a true minus sign, and a plus where
// the sign is asked for. A value that rounds to zero has no sign.
function num(v, signed = false) {
  const rounded = round2(v);
  const body = Math.abs(rounded).toLocaleString(locale(),
    { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
  if (rounded < 0) return MINUS + body;
  return (signed && rounded > 0 ? '+' : '') + body;
}
const pct = v => (Number.isFinite(v) ? `${num(v)}%` : '—');
const pp = v => (Number.isFinite(v) ? `${num(v, true)} ${text().pp}` : '—');

/**
 * page: {
 *   activeType(): the type in force ('average' or one of TYPES),
 *   results: the results the chart is first drawn from (results.js current()),
 *   reference(type): { irr: [...], capm: [...] } at the defaults, no edits,
 *   focus: the page's year focus (year-state.js), which the cards show and
 *     the slim bar's × lets go of,
 * }
 */
export function initCards(options) {
  page = options;
  results = options.results;
  root = document.getElementById('hv-cards');
  if (!root) return null;
  state = options.focus;
  build();

  state.onChange(render);
  document.addEventListener('languageChanged', () => { build(); render(); });
  watchScroll();
  render();
  return state;
}

/** The results the chart now draws: the cards show them. */
export function updateCards(next) {
  results = next;
  render();
}

// The four cards' figures for a year, from the results the chart is drawn from.
export function figuresFor(year) {
  const r = results;
  const type = page.activeType();
  const line = r.lines[type].values;
  const i = r.years.findIndex(y => String(y) === String(year));
  const irr = i >= 0 ? line[i] : null;
  const capm = i >= 0 ? r.norm[i] : null;
  const ok = v => Number.isFinite(v) && v !== null;
  const types = {};
  TYPES.forEach(t => {
    const own = r.lines[t].values;
    types[t] = i >= 0 && ok(own[i]) ? own[i] : null;
  });
  const def = page.reference(type) || {};
  const at = arr => (i >= 0 && arr && ok(arr[i]) ? arr[i] : null);
  return {
    year, index: i,
    irr: ok(irr) ? irr : null,
    capm: ok(capm) && capm !== 0 ? capm : null,
    // The difference of the two figures as the cards show them (shown.js)
    diff: ok(irr) && ok(capm) && capm !== 0 ? shownDiff(irr, capm) : null,
    types,
    defaults: { irr: at(def.irr), capm: at(def.capm) },
  };
}

// The fourth card's bars, in percent of the track: one scale for the three
// rows, from zero to the year's CAPM norm, or to the highest of the three where
// one is above it, so a bar can pass the norm's tick. A negative or missing
// return leaves its track empty. tick is null where there is no norm above zero.
export function typeBars(capm, values) {
  const norm = Number.isFinite(capm) && capm > 0 ? capm : null;
  const vals = values.filter(Number.isFinite);
  const top = Math.max(norm ?? 0, ...vals, 0);
  const scale = top > 0 ? top : 1;
  return {
    widths: values.map(v => (Number.isFinite(v) && v > 0 ? (v / scale) * 100 : 0)),
    tick: norm === null ? null : (norm / scale) * 100,
  };
}

// ---------- drawing ----------

function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

function build() {
  const t = text();
  root.innerHTML = '';
  els = {};

  const grid = el('div', 'hv-cards-grid');
  els.years = [];
  // term: the term the whole title names, for its explanation; without one,
  // the terms inside the title (IRR, CAPM) carry their own.
  const card = (key, label, dot, term) => {
    const c = el('div', `hv-card hv-card-${key}`);
    const l = el('div', 'hv-card-label');
    if (term) l.dataset.term = term;
    if (dot) l.append(el('span', `hv-dot hv-dot-${dot}`));
    // The year the cards show stands in each title, in figures of one width,
    // so the title keeps its length from year to year.
    const year = el('span', 'hv-card-year');
    l.append(...(term ? [document.createTextNode(label)] : termNodes(label)),
      document.createTextNode(' \u00b7 '), year);
    els.years.push(year);
    c.append(l);
    return c;
  };

  const irr = card('irr', t.irr, 'irr', 'irr');
  els.irr = el('div', 'hv-card-value hv-irr');
  els.irrDelta = el('div', 'hv-card-delta');
  irr.append(els.irr, el('div', 'hv-card-sub', t.irrLine), els.irrDelta);

  const capm = card('capm', t.capm, 'capm', 'capm');
  els.capm = el('div', 'hv-card-value hv-capm');
  els.capmDelta = el('div', 'hv-card-delta');
  capm.append(els.capm, el('div', 'hv-card-sub', t.capmLine), els.capmDelta);

  // The third card: the difference, a badge beside it saying where the year
  // stands against the norm, and under it since when (chart.js normStanding,
  // from the same periods as the chart's background).
  const diff = card('diff', t.diff);
  const diffRow = el('div', 'hv-card-value-row');
  els.diff = el('div', 'hv-card-value hv-diff');
  els.normBadge = el('span', 'hv-norm-badge');
  diffRow.append(els.diff, els.normBadge);
  els.normRun = el('div', 'hv-card-sub hv-norm-run');
  els.diffDelta = el('div', 'hv-card-delta');
  diff.append(diffRow, els.normRun, els.diffDelta);

  // At the right of its title, what the dark tick on the bars is: the same
  // tick, small, and "CAPM" in grey, floated to the right of the title's
  // first line, so the title's own text gives way to it there.
  const types = card('types', t.types);
  const typesLabel = types.querySelector('.hv-card-label');
  const key = el('span', 'hv-tick-key');
  const mark = el('span', 'hv-tick-key-mark');
  key.append(mark, document.createTextNode('CAPM'));
  // A key to a mark that is only seen; read aloud first it would only confuse.
  key.setAttribute('aria-hidden', 'true');
  typesLabel.prepend(key);
  const list = el('div', 'hv-type-rows');
  els.rows = {};
  TYPES.forEach(type => {
    const row = el('button', 'hv-type-row');
    row.type = 'button';
    row.dataset.type = type;
    row.setAttribute('aria-label', t.switchTo(t.typeNames[type]));
    const name = el('span', 'hv-type-name', t.typeNames[type]);
    const track = el('span', 'hv-type-track');
    const fill = el('span', 'hv-type-bar');
    const tick = el('span', 'hv-type-tick');
    track.append(fill, tick);
    const value = el('span', 'hv-type-value');
    row.append(name, track, value);
    row.addEventListener('click', () => pageState.set('type', type));
    list.append(row);
    els.rows[type] = { row, fill, tick, value };
  });
  types.append(list);

  grid.append(irr, capm, diff, types);
  root.append(grid);
  els.grid = grid;

  // The slim bar: the same figures on one line, fixed at the top.
  if (!bar) {
    bar = el('div', 'hv-slimbar');
    bar.hidden = true;
    bar.setAttribute('aria-hidden', 'true');
    document.body.append(bar);
  }
  bar.innerHTML = '';
  els.barYear = el('span', 'hv-year');
  const item = (label, cls) => {
    const wrap = el('span', `hv-slim-item ${cls || ''}`);
    wrap.append(el('span', 'hv-slim-label', label));
    const v = el('span', 'hv-slim-value');
    wrap.append(v);
    bar.append(wrap);
    return v;
  };
  bar.append(els.barYear);
  els.barIrr = item(t.short.irr, 'hv-slim-irr');
  els.barCapm = item(t.short.capm, 'hv-slim-capm');
  els.barDiff = item(t.short.diff, 'hv-slim-diff');
  els.barTypes = {};
  TYPES.forEach(type => { els.barTypes[type] = item(t.typeShort[type], 'hv-slim-type'); });
}

// The slim bar's year: the year shown; a pinned year carries its ×.
function yearIndicator(target, snap) {
  target.innerHTML = '';
  const unpin = { onUnpin: event => {
    state.unpin();
    if (event.detail === 0) focusChart();
  } };
  if (snap.pinned !== null && String(snap.pinned) === String(snap.year)) {
    target.append(pinChip(snap.year, unpin));
  } else {
    target.append(plainChip(snap.year));
    if (snap.pinned !== null) target.append(pinChip(snap.pinned, { ...unpin, muted: true }));
  }
}

// A small grey change against the default: the difference of the two figures
// as shown (2.84 against 2.78 is +0.06), so the IRR card and the difference
// card agree, shown once those figures differ, the test the dashed reference
// line is drawn by too (shown.js).
function deltaText(now, was) {
  if (!Number.isFinite(now) || !Number.isFinite(was) || !shownDiffers(now, was)) return '';
  const t = text();
  return `${num(shownDiff(now, was), true)} ${t.pp} ${t.vsDefault}`;
}
function delta(node, now, was) {
  node.textContent = deltaText(now, was);
}

function render() {
  if (!state || !els.grid) return;
  const snap = state.snapshot();
  const f = figuresFor(snap.year);
  const t = text();

  els.years.forEach(node => { node.textContent = String(snap.year ?? ''); });
  els.irr.textContent = pct(f.irr);
  els.capm.textContent = pct(f.capm);
  // The unit in smaller type, so the badge fits beside the figure ("%-punt")
  els.diff.innerHTML = '';
  if (Number.isFinite(f.diff)) {
    els.diff.append(document.createTextNode(num(f.diff, true)),
      el('span', 'hv-unit', ` ${t.pp}`));
  } else {
    els.diff.textContent = '—';
  }
  renderStanding(f);
  delta(els.irrDelta, f.irr, f.defaults.irr);
  delta(els.capmDelta, f.capm, f.defaults.capm);
  const defDiff = Number.isFinite(f.defaults.irr) && Number.isFinite(f.defaults.capm)
    ? shownDiff(f.defaults.irr, f.defaults.capm) : null;
  delta(els.diffDelta, f.diff, defDiff);

  const scale = typeBars(f.capm, TYPES.map(type => f.types[type]));
  const active = page.activeType();
  TYPES.forEach((type, k) => {
    const r = els.rows[type];
    r.row.classList.toggle('active', type === active);
    r.row.setAttribute('aria-pressed', String(type === active));
    r.value.textContent = pct(f.types[type]);
    r.fill.style.width = `${scale.widths[k]}%`;
    r.tick.hidden = scale.tick === null;
    if (scale.tick !== null) r.tick.style.left = `${scale.tick}%`;
  });

  // The slim bar
  yearIndicator(els.barYear, snap);
  els.barIrr.textContent = pct(f.irr);
  els.barCapm.textContent = pct(f.capm);
  els.barDiff.textContent = pp(f.diff);
  TYPES.forEach(type => { els.barTypes[type].textContent = pct(f.types[type]); });
}

function renderStanding(f) {
  const t = text();
  const r = results;
  const st = normStanding(r.years, r.lines[page.activeType()].values, r.norm, f.index);
  els.normBadge.textContent = st.kind ? t.norm[st.kind] : '';
  els.normBadge.hidden = !st.kind;
  let run = '';
  if (st.kind === 'above' || st.kind === 'below') {
    if (st.since !== null) run = t.normSince[st.kind](st.since);
    else if (st.first) run = t.normFirst[st.kind];
  }
  els.normRun.textContent = run;
}

// ---------- the slim bar ----------

// Shown once the cards have slipped under the place where the bar sits, while
// their tab is the one open; worked out again on every scroll, resize and
// page-tab switch (page-state.js 'pageTab'). Appearing that early, the bar leaves the chart's head in
// view below it.
let barHeight = 0;
function measureBar() {
  if (!bar.hidden) { barHeight = bar.offsetHeight; return; }
  bar.style.visibility = 'hidden';
  bar.hidden = false;
  barHeight = bar.offsetHeight;
  bar.hidden = true;
  bar.style.visibility = '';
}
function watchScroll() {
  const update = () => {
    const box = root.getBoundingClientRect();
    const above = box.height > 0 && box.bottom < barHeight;
    if (bar.hidden === !above) return;
    bar.hidden = !above;
    bar.setAttribute('aria-hidden', String(!above));
    if (above) barHeight = bar.offsetHeight;
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', () => {
    measureBar();
    update();
  });
  pageState.onChange('pageTab', () => requestAnimationFrame(update));
  measureBar();
  update();
}
