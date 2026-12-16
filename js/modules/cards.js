// cards.js - The four cards above the main chart, and the slim bar that stands
// in for them once they are scrolled away.
//
// Every figure is read from the series the chart draws (chart.js getSeries),
// for the one year year-state.js says: the latest year, the year under the
// pointer, the year pinned, or the year held in the curve editor. The fourth
// card's three types are the lines the Data tab and the average's dot cloud
// are drawn from; on a type's own tab that type's row is the chart's line.

import i18n, { CARDS_TEXT } from '../i18n.js';
import { getSeries, boxStatsAt, onChartChange, setYearListener, setYearMarks, normStanding, focusChart } from './chart.js';
import { createYearState } from './year-state.js';
import { round2, shownDiff, shownDiffers } from './shown.js';
import { termNodes } from './demo.js';

const TYPES = ['institutional', 'private', 'foreign'];

let page = null;          // what main.js hands over
let root = null;
let bar = null;
let els = {};
let state = null;
let typeCache = null;     // { institutional: [...], ... } for the figures drawn
let typeTimer = null;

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
 *   typeValues(): each type's line on the settings and edits in force,
 *   defaults(type): { irr: [...], capm: [...] } at the defaults, no edits,
 * }
 */
export function initCards(options) {
  page = options;
  root = document.getElementById('hv-cards');
  if (!root) return null;
  state = createYearState(render);
  build();

  setYearListener({
    hover: year => state.hover(year),
    leave: () => state.leave(),
    click: year => state.click(year),
    unpin: () => state.unpin(),
  });
  onChartChange(() => {
    const { years } = getSeries();
    state.setYears(years);
    render();
    refreshTypesSoon();
  });
  document.addEventListener('languageChanged', () => { build(); render(); });
  watchScroll();
  state.setYears(getSeries().years);
  refreshTypes();
  return state;
}

// The year the cards show, for anything else on the page that follows it.
export function shownYear() {
  return state ? state.shown() : null;
}

export function yearState() {
  return state;
}

// Told of the year the cards show, whenever it changes (the curve editor marks
// it as the chart does).
const shownWatchers = [];
let lastShown;
export function onShownYear(fn) {
  shownWatchers.push(fn);
}

// The curve editor: a point dragged or a field focused holds its year.
export function holdYear(year) {
  if (!state) return;
  if (year === null || year === undefined) state.release();
  else state.hold(year);
}

// The four cards' figures for a year, from the chart's own series. Exported for
// tests and for the slim bar.
export function figuresFor(year) {
  const s = getSeries();
  const i = s.years.findIndex(y => String(y) === String(year));
  const irr = i >= 0 ? s.irr[i] : null;
  const capm = i >= 0 ? s.capm[i] : null;
  const ok = v => Number.isFinite(v) && v !== null;
  const type = page.activeType();
  const types = {};
  const lines = typeCache || page.typeValues();
  TYPES.forEach(t => {
    const line = t === type ? s.irr : lines && lines[t];
    types[t] = i >= 0 && line && ok(line[i]) ? line[i] : null;
  });
  const def = page.defaults(type) || {};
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

// ---------- the type rows: worked out once the figures stop moving ----------

function refreshTypes() {
  typeCache = page.typeValues();
  render();
}

function refreshTypesSoon() {
  clearTimeout(typeTimer);
  typeTimer = setTimeout(refreshTypes, 80);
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
    row.addEventListener('click', () => {
      const button = document.querySelector(`.investor-preset-btn[data-preset="${type}"]`);
      if (button) button.click();
    });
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

  els.box = document.getElementById('box-readout');
  els.pin = document.getElementById('chart-pin');
}

// A pinned year as a dark chip with its ×, which unpins it.
function pinChip(year, muted) {
  const t = text();
  const chip = el('button', `hv-year-chip pinned${muted ? ' muted' : ''}`);
  chip.type = 'button';
  chip.setAttribute('aria-label', t.unpin);
  chip.title = t.unpin;
  chip.append(el('span', 'hv-year-num', String(year)), el('span', 'hv-year-x', '\u00d7'));
  // A click from the keyboard (Enter or Space, detail 0) takes the chip
  // away with the focus on it: the focus goes back to the chart.
  chip.addEventListener('click', event => {
    state.unpin();
    if (event.detail === 0) focusChart();
  });
  return chip;
}

// The slim bar's year: the year shown; a pinned year carries its ×.
function yearIndicator(target, snap) {
  target.innerHTML = '';
  if (snap.pinned !== null && String(snap.pinned) === String(snap.year)) {
    target.append(pinChip(snap.year, false));
  } else {
    target.append(el('span', 'hv-year-chip', String(snap.year ?? '')));
    if (snap.pinned !== null) target.append(pinChip(snap.pinned, true));
  }
}

// The chart's title row: the pinned year with its ×, nothing while none is.
function renderPin(snap) {
  const pin = els.pin;
  if (!pin) return;
  const pinned = snap.pinned === null ? '' : String(snap.pinned);
  if (pin.dataset.year === pinned && pin.dataset.lang === lang()) return;
  pin.dataset.year = pinned;
  pin.dataset.lang = lang();
  pin.innerHTML = '';
  if (pinned) pin.append(pinChip(pinned, false));
}

// A small grey change against the default: the difference of the two figures
// as shown (2.84 against 2.78 is +0.06), so the IRR card and the difference
// card agree, shown once those figures differ, the test the dashed reference
// line is drawn by too (shown.js).
export function deltaText(now, was) {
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
  renderPin(snap);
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

  // The chart: the shown year in bold, the pinned year as a line; and in the
  // box view a light readout of the year's box.
  setYearMarks(snap.year, snap.pinned);
  renderBoxReadout(f);
  if (snap.year !== lastShown) {
    lastShown = snap.year;
    shownWatchers.forEach(fn => fn(snap.year));
  }
}

function renderStanding(f) {
  const t = text();
  const s = getSeries();
  const st = normStanding(s.years, s.irr, s.capm, f.index);
  els.normBadge.textContent = st.kind ? t.norm[st.kind] : '';
  els.normBadge.hidden = !st.kind;
  let run = '';
  if (st.kind === 'above' || st.kind === 'below') {
    if (st.since !== null) run = t.normSince[st.kind](st.since);
    else if (st.first) run = t.normFirst[st.kind];
  }
  els.normRun.textContent = run;
}

// The box readout for year index i, as it is shown.
function boxReadoutText(i, year) {
  const b = boxStatsAt(i);
  const t = text();
  return b && Number.isFinite(b.med)
    ? `${year} · ${t.box.min} ${num(b.min)} · Q1 ${num(b.q1)} · ${t.box.med} ${num(b.med)} · Q3 ${num(b.q3)} · ${t.box.max} ${num(b.max)}`
    : `${year}`;
}

// The readout's room in the title row is that of its widest year, in the
// language and with the figures in force (css/cards.css reads it as
// --readout-room): hovering another year changes nothing in the row, and the
// legend beside it (js/modules/chart.js) stands as close as the real readout
// lets it. Measured again only when those texts change, and not while the
// row has no width (a hidden tab), which would measure nothing, nor on a
// phone, where the readout wraps in a row of its own and takes no room beside
// the legend.
let roomFor = '';
function holdReadoutRoom(box, s) {
  const texts = s.years.map((year, i) => boxReadoutText(i, year));
  const key = texts.join('\n');
  if (key === roomFor || !box.getClientRects().length) return;
  if (getComputedStyle(box).whiteSpace !== 'nowrap') return;
  const shown = box.textContent;
  const range = document.createRange();
  let widest = 0;
  for (const line of texts) {
    box.textContent = line;
    range.selectNodeContents(box);
    widest = Math.max(widest, range.getBoundingClientRect().width);
  }
  box.textContent = shown;
  if (!(widest > 0)) return;
  roomFor = key;
  box.style.setProperty('--readout-room', `${Math.ceil(widest) + 1}px`);
}

function renderBoxReadout(f) {
  const box = els.box;
  if (!box) return;
  const s = getSeries();
  // The room is the box view's alone: in the line view the readout takes none
  box.classList.toggle('holds-room', s.view === 'boxplot');
  if (s.view !== 'boxplot' || f.index < 0) {
    box.textContent = '';
    box.hidden = true;
    if (s.view === 'boxplot') holdReadoutRoom(box, s);
    return;
  }
  box.hidden = false;
  holdReadoutRoom(box, s);
  box.textContent = boxReadoutText(f.index, f.year);
}

// ---------- the slim bar ----------

// Shown once the cards have slipped under the place where the bar sits, while
// their tab is the one open; worked out again on every scroll, resize and
// page-tab switch. Appearing that early, the bar leaves the chart's head in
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
    // A phone's width measures no room for the box readout: from a wider one it is
    const s = getSeries();
    if (els.box && s.view === 'boxplot') holdReadoutRoom(els.box, s);
  });
  document.addEventListener('click', event => {
    if (event.target.closest('.tab-button, #compare-types')) requestAnimationFrame(update);
  });
  measureBar();
  update();
}
