// market-group.js - The Market group under the chart: the per-year editor
// (curve-editor.js), the parameter tabs above it, the readout for the
// parameter shown, the note on the sale price and "Reset this parameter".
//
// The editor is a view of one per-year series of the model inputs
// (inputs.js): it is given the published values and the values in force, and
// every change made in it is written back there at once, with its phase (one
// step of a drag still going on, or a finished edit). When the series changes
// anywhere else (Restore defaults, the reset here) the editor is given the
// values again. The editor holds nothing of the series that the inputs do not.

import i18n from '../i18n.js';
import * as inputs from './inputs.js';
import { CurveEditor } from './curve-editor.js';
import { sensitivityLine } from './sensitivity.js';

let editor = null;
let param = null;
let years = [];
let readout = null;
const paramListeners = [];

/**
 * options: years (the chart's entry years, which the editor shows), container
 * (the editor's element, where not the page's own), onYear
 * (the year the editor holds, or null), onMode (whether it works as on a
 * phone), flush() (a drag ended with its last step already written: whatever
 * waits for the drag to rest is done now).
 */
export function initMarketGroup(options) {
  years = [...options.years];
  const container = options.container || document.getElementById('vertical-sliders-container');
  editor = new CurveEditor(container, (values, finished) => {
    const written = inputs.setYears(param, years, values,
      { source: 'editor', phase: finished ? 'done' : 'move' });
    if (!written && finished && options.flush) options.flush();
  }, options.onYear || null, options.onMode || null);

  // A change of the series shown made anywhere but in the editor itself
  inputs.onChange(change => {
    if (change.source !== 'editor' && change.params.includes(param)) showValues();
    updateResetButton();
  });

  bindTabs();
  const reset = document.getElementById('reset-slider-param');
  if (reset) {
    reset.addEventListener('click', () => {
      inputs.restore(`year:${param}`, { source: 'market', phase: 'done' });
    });
  }
  document.addEventListener('languageChanged', writeReadout);

  const open = document.querySelector('.tv-tab[aria-selected="true"]');
  showParam(open ? open.dataset.param : inputs.YEAR_PARAMS[0]);
  return editor;
}

/** The editor itself (for the chart and the guide to line up with it). */
export function marketEditor() {
  return editor;
}

/** The series the editor shows. */
export function shownParam() {
  return param;
}

/** fn(param) runs each time another series is shown. */
export function onParamChange(fn) {
  paramListeners.push(fn);
}

/** The readout above the editor: { param, year, value } (sensitivity.js). */
export function showReadout(entry) {
  readout = entry;
  writeReadout();
}

function writeReadout() {
  const el = document.getElementById('tvp-sensitivity-value');
  if (el && readout) el.innerHTML = sensitivityLine(readout);
}

// The editor given the series shown, as the model inputs hold it
function showValues() {
  const series = inputs.yearSeries(param, years);
  editor.setValues(series.values, series.published);
}

function showParam(next) {
  if (next === param) return;
  param = next;
  const series = inputs.yearSeries(param, years);
  editor.setData(series.years, series.values, param, series.published);
  markTab();
  showPriceNote();
  updateResetButton();
  // The hidden select behind the tabs, which the explanations listen to
  const select = document.getElementById('time-variant-param');
  if (select && select.value !== param) {
    select.value = param;
    select.dispatchEvent(new Event('change'));
  }
  paramListeners.forEach(fn => fn(param));
}

// The parameter tabs. As with the three group tabs, only the open tab is in
// the Tab order and Left and Right open the one beside it.
function bindTabs() {
  const tabs = [...document.querySelectorAll('.tv-tab')];
  tabs.forEach((tab, k) => {
    tab.addEventListener('click', () => showParam(tab.dataset.param));
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(k + step + tabs.length) % tabs.length];
      next.click();
      next.focus();
    });
  });
}

function markTab() {
  document.querySelectorAll('.tv-tab').forEach(tab => {
    const on = tab.dataset.param === param;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
}

// The note on the sale price: the model buys below it. Its place is kept for
// every parameter (css/curve-editor.css), so showing it moves nothing.
function showPriceNote() {
  const note = document.getElementById('tv-price-note');
  if (!note) return;
  const on = param === 'property_price';
  note.classList.toggle('tv-note-off', !on);
  note.setAttribute('aria-hidden', String(!on));
}

function updateResetButton() {
  const button = document.getElementById('reset-slider-param');
  if (button) button.disabled = !inputs.yearChanged(param);
}
