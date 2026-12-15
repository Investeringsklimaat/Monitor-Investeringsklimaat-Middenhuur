// sensitivity.js - How much the return moves for a small change in one input:
// the readout above the per-year editor for the parameter it shows, and the
// numbers beside LTV, op cost and period in the DCF panel.
//
// Each sets the line in force against the same line with that one input raised,
// so the page has all of them worked out again with every change to a setting
// or to a year. They are questions: nothing asked here is kept or drawn.

import { irrCurve } from './api.js';
import { AVERAGE_TYPE, raiseInput } from './dataset.js';

let elements = null;
let stateManager = null;
let investorType = () => null;
let settings = () => ({});

// The page's element references, its state manager, and the active investor
// type and the settings in force, which the page owns and may change at any
// time.
export function initSensitivity(page) {
  ({ elements, stateManager, investorType, settings } = page);
}

// "For 1% increase": the input raised by this share of itself.
const STEP = 0.01;

// A return closer to zero than this, in percent, is too little for a share of it
// to say anything.
const NEXT_TO_NOTHING = 0.05;

// The move of a return, in percent of that return: up is up, below zero too.
// None without both returns, and none of a return next to nothing.
function move(from, to) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || Math.abs(from) < NEXT_TO_NOTHING) return null;
  return (to - from) / Math.abs(from) * 100;
}

// Work out every readout for the line in force.
export function updateSensitivities() {
  const type = investorType();
  const now = settings();
  const line = stateManager.irrData;
  const years = stateManager.yearsData;

  // The editor's: its parameter raised in the latest year, and the return of
  // a purchase in that year.
  const param = stateManager.currentParam;
  if (param) {
    const latest = years.indexOf(Math.max(...years));
    const raised = irrCurve(now, type,
      inputs => raiseInput(inputs, param, years[latest], STEP)).values;
    show(elements.tvpSensitivityValue, move(line[latest], raised[latest]));
  }

  // The panel's: the mean return of the five latest years that have one. The
  // average has no loan share and no holding period of its own to raise.
  const recent = years.map((_, i) => i).filter(i => Number.isFinite(line[i])).slice(-5);
  const mean = values => recent.reduce((sum, i) => sum + (values[i] ?? NaN), 0) / recent.length;
  const readout = (element, changed) => show(element, changed
    ? move(mean(line), mean(irrCurve({ ...now, ...changed }, type).values)) : null);
  const ownSettings = type !== AVERAGE_TYPE;
  readout(elements.ltvSensitivity, ownSettings && { ltv: now.ltv * (1 + STEP) });
  readout(elements.opcostSensitivity, { opCost: now.opCost * (1 + STEP) });
  readout(elements.periodSensitivity, ownSettings && { period: now.period + 1 });
}

// The number with its sign, coloured by it, both of the number as it is shown:
// a move that rounds to 0.00 is neither up nor down. Without a number a dash,
// and the percent sign beside it goes.
function show(element, value) {
  if (!element) return;
  const none = value === null;
  const shown = none ? 0 : Number(value.toFixed(2));
  element.textContent = none ? '—' : `${shown > 0 ? '+' : ''}${shown.toFixed(2)}`;
  element.style.color = none ? '' : shown > 0 ? '#28a745' : shown < 0 ? '#dc3545' : '#4263eb';
  element.nextElementSibling.hidden = none;
}
