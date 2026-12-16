// cards.js - The four cards above the main chart, and the slim bar that stands
// in for them once they are scrolled away.
//
// Every figure is read from the series the chart draws (chart.js getSeries),
// for the one year year-state.js says: the latest year, the year under the
// pointer, the year pinned, or the year held in the curve editor. The fourth
// card's three types are the lines the Data tab and the average's dot cloud
// are drawn from; on a type's own tab that type's row is the chart's line.

import i18n, { CARDS_TEXT } from '../i18n.js';
import { getSeries, boxStatsAt, onChartChange, setYearListener, setYearMarks } from './chart.js';
import { createYearState } from './year-state.js';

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
  const rounded = Math.round(v * 100) / 100;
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
    diff: ok(irr) && ok(capm) && capm !== 0 ? irr - capm : null,
    types,
    defaults: { irr: at(def.irr), capm: at(def.capm) },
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

  const head = el('div', 'hv-cards-head');
  els.year = el('div', 'hv-year');
  els.hint = el('span', 'hv-cards-hint', touch() ? t.hintTouch : t.hint);
  head.append(els.year, els.hint);

  const grid = el('div', 'hv-cards-grid');
  const card = (key, label, dot) => {
    const c = el('div', `hv-card hv-card-${key}`);
    const l = el('div', 'hv-card-label');
    if (dot) l.append(el('span', `hv-dot hv-dot-${dot}`));
    l.append(document.createTextNode(label));
    c.append(l);
    return c;
  };

  const irr = card('irr', t.irr, 'irr');
  els.irr = el('div', 'hv-card-value hv-irr');
  els.irrDelta = el('div', 'hv-card-delta');
  irr.append(els.irr, el('div', 'hv-card-sub', t.irrLine), els.irrDelta);

  const capm = card('capm', t.capm, 'capm');
  els.capm = el('div', 'hv-card-value hv-capm');
  els.capmDelta = el('div', 'hv-card-delta');
  capm.append(els.capm, el('div', 'hv-card-sub', t.capmLine), els.capmDelta);

  const diff = card('diff', t.diff);
  els.diff = el('div', 'hv-card-value hv-diff');
  els.diffDelta = el('div', 'hv-card-delta');
  diff.append(els.diff, els.diffDelta);

  const types = card('types', t.types);
  const list = el('div', 'hv-type-rows');
  els.rows = {};
  TYPES.forEach(type => {
    const row = el('button', 'hv-type-row');
    row.type = 'button';
    row.dataset.type = type;
    row.setAttribute('aria-label', t.switchTo(t.typeNames[type]));
    const name = el('span', 'hv-type-name', t.typeNames[type]);
    const track = el('span', 'hv-type-track');
    const zero = el('span', 'hv-type-zero');
    const fill = el('span', 'hv-type-bar');
    track.append(zero, fill);
    const value = el('span', 'hv-type-value');
    row.append(name, track, value);
    row.addEventListener('click', () => {
      const button = document.querySelector(`.investor-preset-btn[data-preset="${type}"]`);
      if (button) button.click();
    });
    list.append(row);
    els.rows[type] = { row, fill, zero, value };
  });
  types.append(list);

  grid.append(irr, capm, diff, types);
  root.append(head, grid);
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
}

const touch = () => Boolean(window.matchMedia && window.matchMedia('(hover: none)').matches);

// The year indicator: the year shown; a pinned year carries its ×.
function yearIndicator(target, snap) {
  const t = text();
  target.innerHTML = '';
  target.append(el('span', 'hv-year-label', t.year));
  if (snap.pinned !== null && String(snap.pinned) === String(snap.year)) {
    const chip = el('button', 'hv-year-chip pinned');
    chip.type = 'button';
    chip.setAttribute('aria-label', t.unpin);
    chip.title = t.unpin;
    chip.append(el('span', 'hv-year-num', String(snap.year)), el('span', 'hv-year-x', '×'));
    chip.addEventListener('click', () => state.unpin());
    target.append(chip);
  } else {
    target.append(el('span', 'hv-year-chip', String(snap.year ?? '')));
    if (snap.pinned !== null) {
      const back = el('button', 'hv-year-chip pinned muted');
      back.type = 'button';
      back.setAttribute('aria-label', t.unpin);
      back.title = t.unpin;
      back.append(el('span', 'hv-year-num', String(snap.pinned)), el('span', 'hv-year-x', '×'));
      back.addEventListener('click', () => state.unpin());
      target.append(back);
    }
  }
}

// A small grey change against the default, once there is one worth showing.
function delta(node, now, was) {
  const t = text();
  if (Number.isFinite(now) && Number.isFinite(was) && Math.abs(now - was) >= 0.005) {
    node.textContent = `${num(now - was, true)} ${t.pp} ${t.vsDefault}`;
  } else {
    node.textContent = '';
  }
}

function render() {
  if (!state || !els.grid) return;
  const snap = state.snapshot();
  const f = figuresFor(snap.year);
  const t = text();

  yearIndicator(els.year, snap);
  els.irr.textContent = pct(f.irr);
  els.capm.textContent = pct(f.capm);
  els.diff.textContent = pp(f.diff);
  delta(els.irrDelta, f.irr, f.defaults.irr);
  delta(els.capmDelta, f.capm, f.defaults.capm);
  const defDiff = Number.isFinite(f.defaults.irr) && Number.isFinite(f.defaults.capm)
    ? f.defaults.irr - f.defaults.capm : null;
  delta(els.diffDelta, f.diff, defDiff);

  // Bars on one scale for the three rows, from zero, so a negative return
  // runs to the left of the zero line.
  const vals = TYPES.map(type => f.types[type]).filter(Number.isFinite);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals, lo + 1e-9);
  const span = hi - lo || 1;
  const active = page.activeType();
  TYPES.forEach(type => {
    const v = f.types[type];
    const r = els.rows[type];
    r.row.classList.toggle('active', type === active);
    r.row.setAttribute('aria-pressed', String(type === active));
    r.value.textContent = pct(v);
    r.zero.style.left = `${((0 - lo) / span) * 100}%`;
    if (Number.isFinite(v)) {
      r.fill.style.left = `${((Math.min(0, v) - lo) / span) * 100}%`;
      r.fill.style.width = `${(Math.abs(v) / span) * 100}%`;
    } else {
      r.fill.style.width = '0';
    }
  });

  // The slim bar
  yearIndicator(els.barYear, snap);
  els.barYear.querySelector('.hv-year-label')?.remove();
  els.barIrr.textContent = pct(f.irr);
  els.barCapm.textContent = pct(f.capm);
  els.barDiff.textContent = pp(f.diff);
  TYPES.forEach(type => { els.barTypes[type].textContent = pct(f.types[type]); });

  // The chart: the shown year in bold, the pinned year as a line; and in the
  // box view a light readout of the year's box.
  setYearMarks(snap.year, snap.pinned);
  renderBoxReadout(f);
}

function renderBoxReadout(f) {
  const box = els.box;
  if (!box) return;
  const s = getSeries();
  if (s.view !== 'boxplot' || f.index < 0) {
    box.textContent = '';
    box.hidden = true;
    return;
  }
  const b = boxStatsAt(f.index);
  const t = text();
  box.hidden = false;
  box.textContent = b && Number.isFinite(b.med)
    ? `${f.year} · ${t.box.min} ${num(b.min)} · Q1 ${num(b.q1)} · ${t.box.med} ${num(b.med)} · Q3 ${num(b.q3)} · ${t.box.max} ${num(b.max)}`
    : `${f.year}`;
}

// ---------- the slim bar ----------

// Shown while the cards are above the top of the window and their tab is the
// one open; worked out again on every scroll, resize and page-tab switch.
function watchScroll() {
  const update = () => {
    const box = root.getBoundingClientRect();
    const above = box.height > 0 && box.bottom < 0;
    if (bar.hidden === !above) return;
    bar.hidden = !above;
    bar.setAttribute('aria-hidden', String(!above));
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  document.addEventListener('click', event => {
    if (event.target.closest('.tab-button, #compare-types')) requestAnimationFrame(update);
  });
  update();
}
