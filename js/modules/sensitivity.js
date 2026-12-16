// sensitivity.js - How much the return moves for a small change in one input:
// the readout above the per-year editor for the parameter it shows, and the
// lines beside LTV, holding period and operating costs in the Investor and
// Model groups (js/modules/input-groups.js).
//
// Each is a difference in percentage points: the return of a purchase in the
// latest year with that one input raised, less the return as drawn. A rate
// (mortgage rate, inflation, transfer tax) is raised by one percentage point,
// a rent or a price by 1%; the loan share and the operating costs
// by one percentage point and the holding period by a year. The engine is run
// again on the raised input; nothing asked here is kept or drawn.

import i18n, { SENSITIVITY_TEXT } from '../i18n.js';
import { irrCurve } from './api.js';
import { bumpInput } from './dataset.js';
import { esc, formatSigned } from './utils.js';

let elements = null;
let stateManager = null;
let investorType = () => null;
let settings = () => ({});

// The page's element references, its state manager, and the active investor
// type and the settings in force, which the page owns and may change at any
// time.
export function initSensitivity(page) {
  ({ elements, stateManager, investorType, settings } = page);
  document.addEventListener('languageChanged', () => render());
}

// How each per-year parameter is raised: by points or by a share of itself.
export const EDITOR_STEPS = {
  mortgage_rate: { points: 1 },
  cpb_inflation: { points: 1 },
  transfer_tax: { points: 1 },
  monthly_rent: { share: 0.01 },
  property_price: { share: 0.01 },
};

// And the three settings beside which a readout stands.
export const SETTING_STEPS = {
  ltv: now => ({ ltv: now.ltv + 0.01 }),
  opCost: now => ({ opCost: now.opCost + 0.01 }),
  period: now => ({ period: now.period + 1 }),
};

const lang = () => (i18n.getCurrentLanguage() === 'en' ? 'en' : 'nl');

/**
 * The move of the return in a year, in percentage points, for one per-year
 * parameter raised in that year. Null where either return is missing.
 */
export function editorSensitivity(param, year, now, type, base = irrCurve(now, type)) {
  const step = EDITOR_STEPS[param];
  if (!step) return null;
  const i = base.inputs.years.indexOf(year);
  if (i < 0) return null;
  const raised = irrCurve(now, type, inputs => bumpInput(inputs, param, year, step)).values;
  return difference(base.values[i], raised[i]);
}

/** The same for one of the settings: 'ltv', 'opCost' or 'period'. */
export function settingSensitivity(setting, year, now, type, base = irrCurve(now, type)) {
  const i = base.inputs.years.indexOf(year);
  if (i < 0) return null;
  const raised = irrCurve({ ...now, ...SETTING_STEPS[setting](now) }, type).values;
  return difference(base.values[i], raised[i]);
}

function difference(from, to) {
  return Number.isFinite(from) && Number.isFinite(to) ? to - from : null;
}

// What was last worked out, so a language switch only writes it again.
let last = { editor: null };

// Work out the editor's readout for the line in force.
export function updateSensitivities() {
  const type = investorType();
  const now = settings();
  const years = stateManager.yearsData || [];
  if (!years.length) return;
  const year = Math.max(...years);
  const param = stateManager.currentParam;
  last.editor = param ? { param, year, value: editorSensitivity(param, year, now, type) } : null;
  render();
}

// The sentence for one readout, as HTML: the year, the move with its sign and
// unit in bold, and the step it answers.
export function sensitivityText(kind, entry, language = lang()) {
  const words = SENSITIVITY_TEXT[language];
  if (!entry) return '';
  const value = Number.isFinite(entry.value)
    ? `${formatSigned(entry.value, 2, language)} ${words.pp}` : '—';
  return words[kind](entry.year, `<b>${esc(value)}</b>`);
}

function write(element, html) {
  if (element) element.innerHTML = html;
}

// The editor's readout as it is written into the page: the sentence for the
// parameter shown, and under it, invisible, the sentence of every other
// parameter with a figure of the widest kind. All of them share one grid cell
// (css/curve-editor.css), so the line is always as wide as the longest of
// them: switching parameter never changes its width, never wraps the row it
// stands in, and so never moves the editor under it.
export function sensitivityLine(entry, language = lang()) {
  if (!entry) return '';
  const ghosts = Object.keys(EDITOR_STEPS).map(param => '<span class="sens-ghost" aria-hidden="true">'
    + `${sensitivityText(param, { year: entry.year, value: -88.88 }, language)}</span>`);
  return `<span class="sens-now">${sensitivityText(entry.param, entry, language)}</span>${ghosts.join('')}`;
}

function render() {
  if (!elements) return;
  if (last.editor) write(elements.tvpSensitivityValue, sensitivityLine(last.editor));
}
