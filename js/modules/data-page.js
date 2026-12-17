// data-page.js - the Data tab, in reading order: how the investor types differ
// and what they earn, then every value the types share, per year, with its
// source and what kind of figure it is. A sticky bar lists the two sections and
// marks the one in view. The spreadsheet download is made from the same tables.

import i18n, { CARDS_TEXT } from '../i18n.js';
import { esc, formatNumber, formatSigned } from './utils.js';
import { registryPayload, investorTypesPayload, comparisonRows, valueRows } from './data-registry.js';
import { download } from './xlsx.js';
import * as inputs from './inputs.js';
import { onPublish } from './results.js';
import * as pageState from './page-state.js';

const t = key => i18n.t(key);
const lang = () => i18n.getCurrentLanguage();
const pick = obj => (obj && (obj[lang()] || obj.en)) || '';

let REG = null, IC = null, root = null, tip = null;
let topButton = null;

const SECTIONS = [
  ['dp-types', 'Investor types'],
  ['dp-values', 'Values per year'],
];

// A figure in the language's own way, rounded by the page's one rule
// (shown.js), with a true minus sign; thousands grouped as the table has them.
function fmt(series, v) {
  if (v === null || v === undefined) return '';
  return formatNumber(Number(v), series.decimals, lang(), { grouping: true });
}
// A change in percentage points, signed: "+0,12 %-punt", "−0.40 pp".
function fmtPp(v) {
  return `${formatSigned(v, 2, lang())} ${CARDS_TEXT[lang() === 'en' ? 'en' : 'nl'].pp}`;
}
const unitLabel = s => (s.unit === 'EUR' ? '€' : s.unit);

function load() {
  REG = registryPayload();
  // The year the types are compared in is a page choice (page-state.js
  // 'dataYear'); until one is made, the latest.
  IC = investorTypesPayload(pageState.get('dataYear') ?? REG.years[REG.years.length - 1]);
  pageState.set('dataYear', IC.year);
}

// Investor types side by side: only the inputs that differ between types (the
// shared ones are in "Values per year"), then each type's IRR. Under each value
// that differs from the first type, that input's own effect on the type's IRR.
// The CAPM norm is the same for every type and is given once, in the heading.
function icFmt(row, v) {
  if (v === null || v === undefined) return '—';
  return formatNumber(Number(v), row.decimals, lang(), { grouping: true });
}
// A cell: a switch says on or off, anything else its figure.
const icText = (row, c) => (c.text ? pick(c.text) : icFmt(row, c.value));
const icUnit = u => (u === 'EUR' ? '€' : (u === 'yrs' ? t('yrs') : u));

function icEffect(v) {
  const base = IC.types.find(x => x.id === IC.base);
  return `${fmtPp(v)} ${t('vs')} ${esc(pick(base.label))}`;
}

function icCellClass(c) {
  return (c.value === null || c.value === undefined) && !c.text ? 'ic-na' : (c.status ? `st-${c.status}` : '');
}

function typesNorm() {
  const norm = IC.rows.find(r => r.id === 'norm');
  const value = norm ? norm.cells[IC.types[0].id].value : null;
  const legend = IC.rows.some(r => r.edited)
    ? `<span class="ic-legend"><span class="ic-swatch" aria-hidden="true"></span> ${esc(t('Edited legend'))}</span>` : '';
  return value === null ? legend : `${legend}${t('CAPM norm')} <b>${esc(icFmt({ decimals: 2 }, value))}%</b>`;
}

function typesTable() {
  const types = IC.types;
  const head = `<tr><th class="dp-name"></th><th class="dp-unit"></th>${
    types.map(x => `<th>${esc(pick(x.label))}</th>`).join('')}</tr>`;
  const body = IC.groups.map(g => {
    const rows = IC.rows.filter(r => r.group === g.id && r.id !== 'norm'
      && (r.differs || r.edited || r.id === 'irr'));
    if (!rows.length) return '';
    const trs = rows.map(r => {
      const base = r.cells[IC.base];
      const tds = types.map(x => {
        const c = r.cells[x.id];
        const off = r.id !== 'irr' && x.id !== IC.base
          && (c.value ?? null) !== (base.value ?? null);
        const eff = c.effect !== undefined && c.effect !== null
          ? `<small class="ic-eff">${icEffect(c.effect)}</small>` : '';
        return `<td class="ic-cell ${icCellClass(c)}${off ? ' ic-off' : ''}${c.edited ? ' ic-edited' : ''}" data-ic-row="${r.id}"`
          + ` data-ic-type="${x.id}"><span>${esc(icText(r, c))}</span>${eff}</td>`;
      }).join('');
      return `<tr class="${r.id === 'irr' ? 'ic-res' : (r.differs ? 'ic-diff' : 'ic-same')}"><th class="dp-name">`
        + `<span>${esc(pick(r.label))}</span></th><td class="dp-unit">${esc(icUnit(r.unit))}</td>${tds}</tr>`;
    }).join('');
    return `<tr class="dp-group"><th colspan="${types.length + 2}">${esc(pick(g.label))}</th></tr>${trs}`;
  }).join('');
  return `<table class="dp-table ic-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function renderInvestorTypes() {
  if (!IC || !IC.rows) return '';
  const years = IC.years.map(y =>
    `<option value="${y}"${y === IC.year ? ' selected' : ''}>${y}</option>`).join('');
  return `<section class="dp-section" id="dp-types">
    <h3>${t('Investor types')}
      <select class="ic-year" aria-label="${t('Year')}">${years}</select>
      <span class="ic-norm">${typesNorm()}</span></h3>
    <div class="dp-table-wrap">${typesTable()}</div>
  </section>`;
}

// Another year: what it changes is drawn again round the selector, which stays
// the one the reader has the keyboard on.
function showYear(year) {
  IC = investorTypesPayload(year);
  const section = document.getElementById('dp-types');
  section.querySelector('.ic-norm').innerHTML = typesNorm();
  section.querySelector('.dp-table-wrap').innerHTML = typesTable();
  markSection();
  markScroll();
}

function showIcTip(td, ev) {
  const r = IC.rows.find(x => x.id === td.dataset.icRow);
  const ids = td.dataset.icType ? [td.dataset.icType] : IC.types.map(x => x.id);
  const c0 = r.cells[ids[0]];
  const sources = ids.map(id => pick(r.cells[id].source));
  const alike = sources.every(s => s === sources[0]);
  const status = (c0.status ? ` · ${t(c0.status)}` : '')
    + (td.dataset.icType && c0.edited ? ` · ${t('Edited value')}` : '');
  const typeName = td.dataset.icType
    ? ` · ${esc(pick(IC.types.find(x => x.id === td.dataset.icType).label))}` : '';
  const srcHtml = alike
    ? (sources[0] ? `<div>${t('Source')}: ${esc(sources[0])}, ${IC.year}</div>` : '')
    : ids.map((id, i) => (sources[i]
      ? `<div><b>${esc(pick(IC.types.find(x => x.id === id).label))}</b>: ${t('Source')}: `
        + `${esc(sources[i])}, ${IC.year}</div>` : '')).join('');
  tip.innerHTML = `<b>${esc(pick(r.label))} · ${IC.year}${typeName}</b>
    <div>${esc(icText(r, c0))} ${esc(icUnit(r.unit))}${status}</div>${srcHtml}
    ${c0.effect !== undefined && c0.effect !== null && td.dataset.icType
    ? `<div class="dp-tip-chg">${icEffect(c0.effect)}</div>` : ''}`;
  tip.hidden = false;
  placeTip(ev);
}

function seriesById(id) { return REG.series.find(s => s.id === id); }

function cellClass(s, y) {
  const v = s.values[y];
  if (v === null || v === undefined) return 'dp-empty';
  return `st-${s.status[y] || 'actual'}${s.edited && s.edited[y] ? ' dp-edited' : ''}`;
}

// The switch of the risk-free rate row: off, the norm takes the risk-free
// rate; on, the Dutch 10-year government bond yield. The knob stands beside
// the name; its label on the source line below (placeRfLabel). Knob and label
// are one control: a click on either turns it.
function rfKnob() {
  const on = REG.rfSeries === 'bond';
  return `<button type="button" class="dp-rf-toggle" role="switch" aria-checked="${on}"`
    + ` aria-labelledby="dp-rf-label" data-rf-switch><span class="dp-rf-knob" aria-hidden="true"></span></button>`;
}

function rfLabel() {
  return `<span class="dp-rf-label" id="dp-rf-label" lang="${lang()}" data-rf-switch>${esc(t('Rf use bond'))}</span>`;
}

// The label starts under the knob, in the size of the source text, or 9 px
// where that is needed to fit. Where it would run out of the cell it moves
// left, but stays at least 10 px after the source; where even that does not
// fit it takes a line of its own under the source.
function placeRfLabel() {
  if (!root) return;
  const label = root.querySelector('.dp-rf-label');
  if (!label) return;
  const knob = root.querySelector('.dp-rf-toggle');
  const src = label.parentElement.querySelector('.dp-src');
  const cell = label.closest('th');
  if (!knob || !src || !cell || !cell.getBoundingClientRect().width) return;
  const pad = parseFloat(getComputedStyle(cell).paddingRight) || 0;
  const right = cell.getBoundingClientRect().right - pad;
  const srcRight = src.getBoundingClientRect().right;
  const knobLeft = knob.getBoundingClientRect().left;
  for (const size of [getComputedStyle(src).fontSize, '9px']) {
    label.classList.remove('dp-rf-below');
    label.style.marginLeft = '0px';
    label.style.fontSize = size;
    const left = Math.min(knobLeft, right - label.getBoundingClientRect().width);
    if (left >= srcRight + 10) { label.style.marginLeft = `${left - srcRight}px`; return; }
  }
  label.classList.add('dp-rf-below');
}

// The row in force is marked, the other one dimmed.
function rfRowClass(s) {
  if (!s.rf_choice) return '';
  return s.active ? ' class="dp-rf-row dp-rf-on"' : ' class="dp-rf-row dp-rf-off"';
}

function renderTable() {
  const years = REG.years.map(String);
  const head = `<tr><th class="dp-name">${t('Series')}</th><th class="dp-unit">${t('Unit')}</th>${
    years.map(y => `<th>${y}</th>`).join('')}</tr>`;
  const body = REG.groups.map(g => {
    const rows = REG.series.filter(s => s.group === g.id).map(s => {
      const cells = years.map(y =>
        `<td class="${cellClass(s, y)}" data-series="${s.id}" data-year="${y}"><span>${
          esc(fmt(s, s.values[y]))}</span></td>`).join('');
      const name = `<span>${esc(pick(s.label))}</span>`;
      const src = s.source && s.source.name
        ? `<small class="dp-src">${t('Source')}: ${esc(s.source.name)}</small>` : '';
      return `<tr${rfRowClass(s)}><th class="dp-name">${s.rf_choice === 'published'
        ? `<div class="dp-rf-line">${name}${rfKnob()}</div><div class="dp-rf-src">${src}${rfLabel()}</div>`
        : `${name}${src}`}</th><td class="dp-unit">${esc(unitLabel(s))}</td>${cells}</tr>`;
    }).join('');
    return `<tr class="dp-group"><th colspan="${years.length + 2}">${esc(pick(g.label))}</th></tr>${rows}`;
  }).join('');
  const legend = REG.series.some(s => s.edited && Object.keys(s.edited).length)
    ? `<span class="ic-norm"><span class="ic-legend"><span class="ic-swatch" aria-hidden="true"></span> ${
      esc(t('Edited legend'))}</span></span>` : '';
  return `<section class="dp-section" id="dp-values">
    <h3>${t('Values per year')}${legend}</h3>
    <div class="dp-table-wrap"><table class="dp-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
  </section>`;
}

// Sticky bar: the sections, the one in view marked; the download at the right.
function renderNav() {
  const links = SECTIONS.map(([id, key]) =>
    `<a href="#${id}" class="dp-nav-link" data-section="${id}">${t(key)}</a>`).join('');
  return `<nav class="dp-nav" aria-label="${t('Data')}">
    <div class="dp-nav-links">${links}</div>
    <div class="dp-nav-meta"><button type="button" class="dp-download" data-download>Excel ↓</button></div>
  </nav>`;
}

// The disclaimer, credits, data sources and the link to the code are the
// page's one footer, under both tabs (index.html).

function render() {
  if (!root || !REG) return;
  root.innerHTML = `
    ${renderNav()}
    ${renderInvestorTypes()}
    ${renderTable()}`;
  markSection();
  markScroll();
  placeRfLabel();
}

// A wide table that goes on past its right edge fades out there, so it shows
// that it scrolls; scrolled to its end, it does not.
function markScroll() {
  if (!root) return;
  root.querySelectorAll('.dp-table-wrap').forEach(wrap => {
    wrap.classList.toggle('dp-more', wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 2);
  });
}

function saveWorkbook() {
  const l = lang();
  const [name, rows] = comparisonRows(IC.year, l);
  const types = IC.types.length;
  const values = valueRows(l);
  download([
    ['Data', values, [18, 40, 8, 40, 36].concat(REG.years.map(() => 10), [34])],
    [name, rows, [18, 44, 7].concat(
      Array(types).fill(14), Array(Math.max(0, types - 1)).fill(22), [90, 40])],
  ], 'Monitor-Investeringsklimaat-Middenhuur.xlsx');
}

function navOffset() {
  const nav = root && root.querySelector('.dp-nav');
  return nav ? nav.offsetHeight + 8 : 0;
}

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (!el) return;
  window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - navOffset(),
    behavior: 'smooth' });
}

// Mark the section whose top has passed under the bar; at the very bottom, the last.
function markSection() {
  if (!root || !root.offsetParent) { if (topButton) topButton.hidden = true; return; }
  const offset = navOffset() + 4;
  let current = SECTIONS[0][0];
  SECTIONS.forEach(([id]) => {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top - offset <= 0) current = id;
  });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) {
    current = SECTIONS[SECTIONS.length - 1][0];
  }
  root.querySelectorAll('.dp-nav-link')
    .forEach(a => a.classList.toggle('on', a.dataset.section === current));
  const link = root.querySelector('.dp-nav-link.on');
  if (link) link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (topButton) topButton.hidden = scrollY < 500;
}

function showTip(td, ev) {
  const s = seriesById(td.dataset.series);
  const y = td.dataset.year;
  const v = s.values[y];
  if (v === null || v === undefined) return hideTip();
  const edited = s.edited && s.edited[y] ? ` · ${t('Edited value')}` : '';
  tip.innerHTML = `<b>${esc(pick(s.label))} · ${y}</b><div>${esc(fmt(s, v))} ${
    esc(unitLabel(s))} · ${t(s.status[y] || 'actual')}${edited}</div>
    ${s.source && s.source.name ? `<div>${t('Source')}: ${esc(s.source.name)}, ${y}</div>` : ''}`;
  tip.hidden = false;
  return placeTip(ev);
}

function placeTip(ev) {
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  let x = ev.clientX + 14;
  let yy = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (yy + h > innerHeight - 8) yy = ev.clientY - h - 14;
  tip.style.left = `${Math.max(8, x)}px`;
  tip.style.top = `${Math.max(8, yy)}px`;
}

function hideTip() { if (tip) tip.hidden = true; }

// Drawn again where the reader is: the tables keep their sideways scroll and a
// switch that had the keyboard keeps it.
function refresh() {
  if (!root || !REG) return;
  const lefts = [...root.querySelectorAll('.dp-table-wrap')].map(w => w.scrollLeft);
  const focused = document.activeElement && root.contains(document.activeElement)
    && document.activeElement.matches('[data-rf-switch]');
  load();
  render();
  root.querySelectorAll('.dp-table-wrap').forEach((w, i) => { if (lefts[i]) w.scrollLeft = lefts[i]; });
  if (focused) {
    const box = root.querySelector('[data-rf-switch]');
    if (box) box.focus();
  }
  markScroll();
}

function bind() {
  root.addEventListener('click', e => {
    if (e.target.closest('[data-download]')) { saveWorkbook(); return; }
    if (e.target.closest('[data-rf-switch]')) {
      // The norm is worked out again on the change, and the tab drawn once
      // with it when the results are handed out (onPublish below).
      inputs.set('rfSeries', REG.rfSeries === 'bond' ? 'published' : 'bond');
      return;
    }
    const link = e.target.closest('.dp-nav-link');
    if (link) { e.preventDefault(); scrollToSection(link.dataset.section); }
  });
  root.addEventListener('change', e => {
    if (e.target.matches('.ic-year')) pageState.set('dataYear', Number(e.target.value));
  });
  root.addEventListener('mousemove', e => {
    const td = e.target.closest('td[data-series]');
    if (td) return showTip(td, e);
    const ic = e.target.closest('td[data-ic-row]');
    if (ic) return showIcTip(ic, e);
    return hideTip();
  });
  root.addEventListener('mouseleave', hideTip);
  document.addEventListener('languageChanged', render);
  // New results while this tab is open: drawn once with them. While it is
  // hidden nothing is drawn; it is drawn when it is shown (showDataPage).
  onPublish(() => { if (root.offsetParent) refresh(); });
  window.addEventListener('scroll', () => requestAnimationFrame(markSection), { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(() => { markSection(); markScroll(); placeRfLabel(); }));
  // The Data tab is hidden until it is opened: place the label once it has a size.
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => placeRfLabel()).observe(root);
  // A table scrolled sideways: scroll events do not bubble, so they are caught
  // on their way down.
  root.addEventListener('scroll', event => {
    if (event.target.classList && event.target.classList.contains('dp-table-wrap')) markScroll();
  }, { capture: true, passive: true });

  // Back to top: shown on the Data tab once the reader has scrolled down
  topButton = document.createElement('button');
  topButton.type = 'button';
  topButton.className = 'dp-top';
  topButton.hidden = true;
  topButton.textContent = '↑';
  topButton.setAttribute('aria-label', t('Back to top'));
  topButton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(topButton);
  // Leaving the Data tab hides it
  pageState.onChange('pageTab', () => requestAnimationFrame(markSection));
  // Another year chosen while the tab is open; a year chosen while it is
  // hidden is taken when it is next drawn (load).
  pageState.onChange('dataYear', year => {
    if (IC && IC.year !== year && root.offsetParent) showYear(year);
  });
}

export async function showDataPage() {
  if (!root) {
    root = document.getElementById('data-page');
    tip = document.createElement('div');
    tip.className = 'dp-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    bind();
    root.innerHTML = '<p class="dp-sub">…</p>';
  }
  load();
  render();
}
