// input-groups.js - The frame under the chart where everything that can be
// changed sits, in three groups shown as tabs: Market (the per-year editor,
// js/modules/curve-editor.js), Investor and Model.
//
// Investor is a small table: loan share, mortgage spread and holding period
// for each of the three investor types, then the taxes in force (read only).
// The active type's column is highlighted and is the one that can be moved; on
// the average's tab none is highlighted and all three can be moved.
//
// Model holds the settings every type shares, in two blocks named after the
// card they move: the expected return and the required return (CAPM norm).
//
// Every control writes straight into the one state (js/modules/inputs.js) and
// the page follows at once. A value away from its default is marked as an
// edited year is in the editor, and has a small reset of its own. A group with
// such a value carries a mark on its tab, and "Restore defaults", under the
// groups, can be used while anything at all is away from its default.
//
// Everything here is drawn from the stores: the model inputs, the page's
// choices (page-state.js) and the published data (dataset.js); the readouts
// are handed over with the results (updateGroupSensitivities).
//
// Which group is open, and the type in force, are page choices
// (page-state.js 'group' and 'type'): the group tabs choose the group, and the
// frame shows whatever is chosen.
//
// On a desktop the three groups are laid over one another, so the frame has
// one height and a switch of group moves nothing on the page. On a phone each
// group takes its own height.

import i18n, { INPUTS_TEXT, SENSITIVITY_TEXT } from '../i18n.js';
import * as inputs from './inputs.js';
import * as pageState from './page-state.js';
import * as D from './dataset.js';
import { esc, formatNumber, formatSigned } from './utils.js';
import { termHtml } from './demo.js';

const GROUPS = ['market', 'investor', 'model'];
const HINT_KEYS = { market: 'Editor hint', investor: 'Inputs hint', model: 'Inputs hint' };

let started = false;
let settingsConfig = {};  // the per-type references and their sources
let taxRates = {};        // the rates in force per type (dataset.js)
let builtFor = '';
let sensitivities = { year: null, ltv: {}, period: {}, opCost: null };

const lang = () => (i18n.getCurrentLanguage() === 'en' ? 'en' : 'nl');
const t = key => INPUTS_TEXT[lang()][key] ?? key;
const fmt = (value, decimals) => formatNumber(value, decimals, lang());

/** The frame and its groups, once the published data is in. */
export function initInputGroups() {
  started = true;
  settingsConfig = D.data().investorSettings || {};
  taxRates = D.investorTaxRates();
  document.querySelectorAll('.ig-group-tab').forEach(tab => {
    tab.addEventListener('click', () => openGroup(tab.dataset.group));
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = GROUPS[(GROUPS.indexOf(tab.dataset.group) + step + GROUPS.length) % GROUPS.length];
      openGroup(next);
      document.querySelector(`.ig-group-tab[data-group="${next}"]`)?.focus();
    });
  });
  document.addEventListener('languageChanged', () => { builtFor = ''; render(); showHint(); });
  inputs.onChange(() => { sync(); refreshMarks(); });
  pageState.onChange('type', showType);
  // "Restore defaults": every model input back on its default, in one change
  const restore = document.getElementById('reset-defaults');
  if (restore) restore.addEventListener('click', () => inputs.restoreGroups({ source: 'reset', phase: 'done' }));
  render();
  showGroup(pageState.get('group'));
}

// Who is told that a group was opened (onGroupOpen)
const openListeners = [];

/**
 * fn(name) runs each time a group is opened, once it is shown. On a phone a
 * closed group is display: none, so what it holds had no width while it was
 * closed and measured and drew nothing; it is told here, by a direct call,
 * to draw itself once now.
 */
export function onGroupOpen(fn) {
  openListeners.push(fn);
}

/** Open one group; with scroll, bring the frame into sight. */
export function openGroup(name, { scroll = false } = {}) {
  if (!GROUPS.includes(name)) return;
  pageState.set('group', name);
  if (scroll) {
    const frame = document.getElementById('inputs-frame');
    if (frame) frame.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

// The group chosen, shown; then whoever listens is told. Bound here when the
// module loads, so the group is shown before anyone else hears of the change.
pageState.onChange('group', showGroup);

function showGroup(name) {
  document.querySelectorAll('.ig-group-tab').forEach(tab => {
    const on = tab.dataset.group === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('.ig-panel').forEach(panel => {
    const on = panel.dataset.group === name;
    panel.classList.toggle('ig-off', !on);
    panel.setAttribute('aria-hidden', String(!on));
  });
  showHint();
  openListeners.forEach(fn => fn(name));
}

// Whether the curve editor works as on a phone (a tap on a year, one field):
// its hint says so there. Told by the editor itself (js/main.js).
let editorPhone = false;
export function setEditorPhone(phone) {
  if (phone === editorPhone) return;
  editorPhone = phone;
  showHint();
}

function showHint() {
  const hint = document.getElementById('ig-hint');
  if (!hint) return;
  // A touch screen taps: the editor's hint says so there
  const touch = window.matchMedia && (window.matchMedia('(hover: none)').matches
    || window.matchMedia('(pointer: coarse)').matches);
  let key = HINT_KEYS[pageState.get('group')];
  if (key === 'Editor hint' && editorPhone) key = 'Editor hint phone';
  else if (key === 'Editor hint' && touch) key = 'Editor hint touch';
  hint.setAttribute('data-i18n', key);
  hint.textContent = i18n.t(key);
}

/** The marks on the group tabs. */
function refreshMarks() {
  const changed = {
    market: inputs.yearChanged(),
    investor: inputs.investorChanged(),
    model: inputs.modelChanged(),
  };
  document.querySelectorAll('.ig-group-tab').forEach(tab => {
    const mark = tab.querySelector('.ig-mark');
    const on = changed[tab.dataset.group];
    if (mark) mark.hidden = !on;
    tab.classList.toggle('ig-changed', on);
    tab.title = on ? t('changedTab') : '';
  });
  // Restore defaults sets back what the three groups hold, and is active
  // while one of them is marked
  const restore = document.getElementById('reset-defaults');
  if (restore) restore.disabled = !inputs.groupsChanged();
  if (started) syncTaxes();
}

// Redrawn for the type in force when another is chosen.
function showType() {
  builtFor = '';
  render();
}

// ---------------------------------------------------------------------------
// The controls.

// One setting: a slider, its number, the unit, and the reset that shows while
// the value is away from its default. `type` is null for a shared setting.
function control(key, type, label) {
  const spec = inputs.SPECS[key];
  const unit = spec.unit === 'years' ? t('years') : spec.unit;
  const name = esc(label);
  return `<div class="ig-input" data-key="${key}" data-type="${type || ''}">
    <input type="range" class="ig-range" min="${spec.min}" max="${spec.max}" step="${spec.step}" aria-label="${name}">
    <span class="ig-numwrap"><input type="text" class="ig-num" inputmode="decimal" autocomplete="off" aria-label="${name}"><span class="ig-unit">${esc(unit)}</span></span>
    <button type="button" class="ig-reset" aria-label="${esc(t('resetOne'))}: ${name}" title="${esc(t('resetOne'))}" hidden>&#x21BA;</button>
  </div>`;
}

function switchControl(key, label) {
  return `<div class="ig-input ig-switch-row" data-key="${key}" data-type="">
    <label class="ig-switch"><input type="checkbox" class="ig-check"><span>${esc(label)}</span></label>
    <button type="button" class="ig-reset" aria-label="${esc(t('resetOne'))}: ${esc(label)}" title="${esc(t('resetOne'))}" hidden>&#x21BA;</button>
  </div>`;
}

const valueOf = (key, type) => (type ? inputs.typeValues(type)[key] : inputs.get(key));

function setValue(key, type, value) {
  if (type) inputs.setType(type, key, value);
  else inputs.set(key, value);
}

function parse(text) {
  const value = parseFloat(String(text).trim().replace(/\s/g, '').replace(',', '.').replace('%', '').replace('−', '-'));
  return Number.isFinite(value) ? value : null;
}

function bindControls(root) {
  root.querySelectorAll('.ig-input').forEach(box => {
    const key = box.dataset.key;
    const type = box.dataset.type || null;
    const spec = inputs.SPECS[key];
    const range = box.querySelector('.ig-range');
    const num = box.querySelector('.ig-num');
    const check = box.querySelector('.ig-check');
    const reset = box.querySelector('.ig-reset');

    if (range) {
      range.addEventListener('input', () => setValue(key, type, Number(range.value) / spec.factor));
    }
    if (num) {
      const take = () => {
        const value = parse(num.value);
        if (value === null) { syncBox(box, true); return; }
        setValue(key, type, value / spec.factor);
        // A value outside the limits, or with more decimals, is shown as taken
        syncBox(box, true);
      };
      num.addEventListener('change', take);
      num.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); take(); num.select(); }
        if (event.key === 'Escape') { event.preventDefault(); syncBox(box, true); num.blur(); }
      });
      num.addEventListener('focus', () => num.select());
    }
    if (check) check.addEventListener('change', () => setValue(key, type, check.checked));
    if (reset) {
      reset.addEventListener('click', () => {
        inputs.reset(key, type);
        // The keyboard goes on from the value, the reset having gone
        (num || check)?.focus({ preventScroll: true });
      });
    }
  });
}

// One control on the value in force. A number being typed is left alone unless
// `force`.
function syncBox(box, force = false) {
  const key = box.dataset.key;
  const type = box.dataset.type || null;
  const spec = inputs.SPECS[key];
  const value = valueOf(key, type);
  const changed = inputs.isChanged(key, type);
  const range = box.querySelector('.ig-range');
  const num = box.querySelector('.ig-num');
  const check = box.querySelector('.ig-check');
  if (range) range.value = String(value * spec.factor);
  if (num && (force || document.activeElement !== num)) {
    num.value = fmt(value * spec.factor, spec.decimals);
    num.style.width = `${Math.max(num.value.length, 2) + 1.2}ch`;
  }
  if (check) check.checked = Boolean(value);
  box.classList.toggle('edited', changed);
  const reset = box.querySelector('.ig-reset');
  if (reset) reset.hidden = !changed || box.classList.contains('ig-locked');
}

// ---------------------------------------------------------------------------
// Investor.

function sourceOf(type, key) {
  const entry = settingsConfig.settings?.[type]?.[key];
  return entry && entry.source ? entry : null;
}

function dataYear() {
  const rates = taxRates.institutional || Object.values(taxRates)[0];
  return rates?.reference_year;
}

function sourceLine(name, year) {
  if (!name) return '';
  return `<span class="ig-src">${esc(t('source'))}: ${esc(name)}${year ? `, ${esc(year)}` : ''}</span>`;
}

function rate(value) {
  const pct = value * 100;
  return `${fmt(pct, Math.abs(pct % 1) < 1e-9 ? 0 : 1)}%`;
}

function taxCell(type, key) {
  const rates = taxRates[type];
  if (!rates) return '—';
  if (key === 'box3') {
    const components = rates.box3_components;
    if (!components) return '—';
    const year = rates.reference_year;
    const c = components[String(year)] ?? components[Object.keys(components).sort().pop()];
    const ltv = inputs.typeValues(type).ltv;
    const value = Number(c.tax_rate) * (Number(c.implied_roi) - Number(c.implied_interest) * ltv);
    return `${fmt(value * 100, 2)}%`;
  }
  if (key === 'transfer_tax') {
    const used = transferTaxInUse(rates.reference_year);
    if (used) return rate(used.value / 100);
  }
  const value = rates.taxes?.[key];
  return value === undefined ? '—' : rate(value);
}

// The transfer tax the calculation uses in a year, in percent: the reader's
// edit in the Market group where there is one, else the published rate; and
// whether it is an edit.
export function transferTaxInUse(year) {
  if (!year) return null;
  const at = inputs.address.year('transfer_tax', year);
  const value = inputs.value(at);
  if (!Number.isFinite(value)) return null;
  return { value, edited: inputs.changedAt(at) };
}

// The read-only taxes on the rates in use, the transfer tax following an edit
// in the Market group (after every change of the model inputs).
function syncTaxes() {
  document.querySelectorAll('#ig-investor [data-tax]').forEach(cell => {
    const type = cell.dataset.type;
    const key = cell.dataset.tax;
    cell.textContent = taxCell(type, key);
    const used = key === 'transfer_tax' ? transferTaxInUse(taxRates[type]?.reference_year) : null;
    cell.classList.toggle('edited', Boolean(used && used.edited));
  });
}

const TAX_ROWS = ['transfer_tax', 'corporate_tax', 'vat', 'box3'];

function investorHtml() {
  const active = pageState.get('type');
  const onAverage = active === D.AVERAGE_TYPE;
  const cls = type => {
    if (onAverage) return '';
    return type === active ? ' ig-active' : ' ig-locked';
  };
  const head = D.AVERAGE_OF.map(type => `<div class="ig-th${cls(type)}" data-col="${type}">${esc(t(type))}</div>`).join('');
  const settingRow = key => {
    const cells = D.AVERAGE_OF.map(type => {
      const source = sourceOf(type, key);
      const sens = key === 'ltv' || key === 'period'
        ? `<span class="ig-sens" data-sens="${key}" data-type="${type}"></span>` : '';
      return `<div class="ig-td${cls(type)}" data-col="${type}"><span class="ig-cell-type">${esc(t(type))}</span>${control(key, type, `${t(key)} ${t(type)}`)}<span class="ig-cell-foot">${sens}${source ? sourceLine(source.source, source.year || dataYear()) : ''}</span></div>`;
    }).join('');
    const sub = key === 'mortgage_spread'
      ? `<span class="ig-sub">${esc(t('mortgage_spread_sub'))}</span>`
      : `<span class="ig-sub ig-sens-head" data-sens-head="${key}"></span>`;
    const term = key === 'ltv' ? ' data-term="ltv"' : '';
    return `<div class="ig-tr"><div class="ig-rh"><span class="ig-name"${term}>${esc(t(key))}</span>${sub}</div>${cells}</div>`;
  };
  // The taxes are the tax authority's: their source stands once, by the heading
  const taxSources = settingsConfig.taxes || {};
  const publishers = [...new Set(TAX_ROWS.map(key => taxSources[key]).filter(Boolean))].join(', ');
  const taxRow = key => `<div class="ig-tr ig-tax"><div class="ig-rh"><span class="ig-name">${esc(t(key))}</span></div>${D.AVERAGE_OF.map(type =>
    `<div class="ig-td${cls(type)}" data-col="${type}"><span class="ig-cell-type">${esc(t('short')[type])}</span><span class="ig-static" data-tax="${key}" data-type="${type}">${taxCell(type, key)}</span></div>`).join('')}</div>`;
  return `<div class="ig-table${onAverage ? ' ig-all' : ''}">
    <div class="ig-tr ig-head"><div class="ig-rh"></div>${head}</div>
    ${inputs.TYPE_KEYS.map(settingRow).join('')}
    <div class="ig-tr ig-group-row"><div class="ig-rh"><span class="ig-name">${esc(t('taxes'))}</span>${sourceLine(publishers, dataYear())}</div></div>
    ${TAX_ROWS.map(taxRow).join('')}
  </div>`;
}

// ---------------------------------------------------------------------------
// Model.

// The labels that are a term, for its explanation (demo.js).
const MODEL_TERMS = { beta: 'beta', liqPremium: 'liq' };

function modelRow(key, note = '') {
  const label = t(key);
  const term = MODEL_TERMS[key] ? ` data-term="${MODEL_TERMS[key]}"` : '';
  const body = inputs.SPECS[key].kind === 'switch' ? switchControl(key, label)
    : `<span class="ig-name"${term}>${esc(label)}</span>${control(key, null, label)}`;
  return `<div class="ig-mrow${inputs.SPECS[key].kind === 'switch' ? ' ig-mswitch' : ''}">${body}<span class="ig-note" data-note="${key}">${note}</span></div>`;
}

function modelHtml() {
  return `<div class="ig-model">
    <section class="ig-block">
      <h5 class="ig-block-title">${esc(t('returnBlock'))}</h5>
      ${modelRow('opCost')}
      ${modelRow('rentSpread', esc(i18n.t('Rent growth = CPB + spread')))}
      ${modelRow('longtermInflation', esc(i18n.t('For years beyond 2026')))}
      ${modelRow('useCpbExit')}
    </section>
    <section class="ig-block">
      <h5 class="ig-block-title">${termHtml(t('normBlock'))}</h5>
      ${modelRow('beta')}
      ${modelRow('liqPremium')}
      ${modelRow('rfFollowsMortgage')}
    </section>
  </div>`;
}

// ---------------------------------------------------------------------------
// Drawing.

function render() {
  if (!started) return;
  const investor = document.getElementById('ig-investor');
  const model = document.getElementById('ig-model');
  const key = `${lang()}|${pageState.get('type')}`;
  if (investor && model && builtFor !== key) {
    investor.innerHTML = investorHtml();
    model.innerHTML = modelHtml();
    investor.querySelectorAll('.ig-locked .ig-range, .ig-locked .ig-num').forEach(el => { el.disabled = true; });
    investor.querySelectorAll('.ig-locked .ig-input').forEach(box => box.classList.add('ig-locked'));
    bindControls(investor);
    bindControls(model);
    builtFor = key;
  }
  sync();
  refreshMarks();
}

// Every control, tax and note on the values in force.
function sync() {
  document.querySelectorAll('#ig-investor .ig-input, #ig-model .ig-input').forEach(box => syncBox(box));
  syncTaxes();
  // What each switch uses, on and off
  const switchNote = (key, on, off) => {
    const note = document.querySelector(`#ig-model [data-note="${key}"]`);
    if (note) note.textContent = i18n.t(inputs.get(key) ? on : off);
  };
  switchNote('useCpbExit', 'CPB growth on', 'CPB growth off');
  switchNote('rfFollowsMortgage', 'Rf follows on', 'Rf follows off');
  spreadInUse();
  writeSensitivities();
}

// The rent spread is added to CPB's inflation, so with CPB-based growth off it
// is not used: its slider, number and reset are greyed out and disabled (a
// disabled control is passed over by Tab as well), its formula line greyed.
function spreadInUse() {
  const box = document.querySelector('#ig-model .ig-input[data-key="rentSpread"]');
  if (!box) return;
  const off = !inputs.get('useCpbExit');
  box.closest('.ig-mrow')?.classList.toggle('ig-disabled', off);
  box.querySelectorAll('.ig-range, .ig-num, .ig-reset').forEach(el => { el.disabled = off; });
}

/**
 * The sensitivities beside the loan share and the holding period (each type's
 * own) and the operating costs (the tab in force), in percentage points, for
 * the latest year: { year, ltv, period, opCost } as sensitivity.js readouts
 * gives them. Handed over by the page after a change has settled.
 */
export function updateGroupSensitivities(readout) {
  if (!readout) return;
  sensitivities = { year: readout.year, ltv: readout.ltv, period: readout.period, opCost: readout.opCost };
  writeSensitivities();
}

function writeSensitivities() {
  const { year } = sensitivities;
  if (!year) return;
  const pp = SENSITIVITY_TEXT[lang()].pp;
  document.querySelectorAll('#ig-investor [data-sens]').forEach(span => {
    const value = sensitivities[span.dataset.sens]?.[span.dataset.type];
    span.textContent = Number.isFinite(value) ? `${formatSigned(value, 2, lang())} ${pp}` : '';
  });
  document.querySelectorAll('#ig-investor [data-sens-head]').forEach(span => {
    span.textContent = t(span.dataset.sensHead === 'ltv' ? 'sensLtv' : 'sensPeriod')(year);
  });
  const opCost = document.querySelector('#ig-model [data-note="opCost"]');
  if (opCost) {
    const value = sensitivities.opCost;
    opCost.innerHTML = Number.isFinite(value)
      ? SENSITIVITY_TEXT[lang()].opCost(year, `<b>${esc(`${formatSigned(value, 2, lang())} ${pp}`)}</b>`) : '';
  }
}
