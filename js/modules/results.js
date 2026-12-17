// results.js - Results: everything the page shows, worked out once for each
// state of the model inputs (inputs.js) and handed to every place that shows
// it.
//
// This is the one path from the model inputs to the arithmetic (engine.js and
// dataset.js). For a state of the inputs (its version) it works out each of
// the three investor types' lines once, the average as their plain mean, and
// the CAPM norm, and keeps with them the inputs they were worked out with; the
// lines at the defaults (the dashed reference and the cards' change against
// it) are worked out once per visit. A question about one input raised
// (lineOn, which the readouts in sensitivity.js ask) is put to the inputs of
// the results it is read against. Nothing here draws or reads the page.

import * as D from './dataset.js';
import * as engine from './engine.js';
import * as inputs from './inputs.js';

// ---------------------------------------------------------------------------
// The arithmetic, on inputs given.

/**
 * One type's return per entry year on its settings and the edits given: the
 * engine's numbers (inputs) and the returns (values). ask, when given, changes
 * the engine's numbers first: a question about an input, which leaves nothing
 * behind.
 */
export function typeLine(type, settings, edits, ask = null) {
  const frame = D.engineInputs(type, edits);
  if (ask) ask(frame);
  return { inputs: frame, values: engine.curve(frame, settings) };
}

/**
 * The plain mean of the three types' lines, year by year. A year one of them
 * cannot be priced in has no average.
 */
export function meanLine(legs) {
  return legs[0].map((_, i) => {
    const each = legs.map(leg => leg[i]);
    if (!each.every(Number.isFinite)) return null;
    return each.reduce((a, b) => a + b, 0) / each.length;
  });
}

/**
 * The average of the three types: each on its own loan share, holding period
 * and rate spread (own(type)) and the shared settings given.
 */
export function averageLine(settings, edits, own, ask = null) {
  const legs = D.AVERAGE_OF.map(type => {
    const o = own(type);
    return typeLine(type, { ...settings, ltv: o.ltv, period: o.period,
      mortgageSpread: o.mortgage_spread }, edits, ask);
  });
  return { inputs: legs[0].inputs, values: meanLine(legs.map(leg => leg.values)),
    legs: legs.map(leg => leg.values) };
}

// The points the reader moved each year's mortgage rate by, which the
// risk-free rate follows when rfFollowsMortgage is on; null when it does not.
function rfShift({ rfFollowsMortgage }, edits) {
  return rfFollowsMortgage ? D.mortgageRateShift(edits) : null;
}

/**
 * The CAPM norm per year: { year: value }, with 0 where it cannot be worked
 * out. The risk-free rate of a year follows the reader's change to that year's
 * mortgage rate when rfFollowsMortgage is on.
 */
function normByYear(shared, edits) {
  const { beta, liqPremium, rfSeries } = shared;
  const out = {};
  for (const row of D.requiredReturns(beta, liqPremium, null, rfShift(shared, edits), rfSeries)) {
    out[row.year] = Number.isFinite(row.value) ? row.value : 0;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The results for the inputs as they stand.

let memo = null;

/**
 * The results for the model inputs as they stand, worked out once per state:
 * {
 *   version,          the inputs' version they belong to
 *   years,            the chart's entry years
 *   lines,            per type and for the average: { inputs, values }; the
 *                     average also has legs, the three types' values
 *   norm,             the CAPM norm per year, in the order of years
 *   inputs,           what they were worked out with: { edits (the per-year
 *                     edits, as dataset.js takes them), shared (the shared
 *                     settings), types (each type's own three), changed
 *                     (anything away from its default) }
 *   settings,         per type and for the average: the settings the engine
 *                     took (inputs.js engineSettings)
 *   riskFree,         { year: the risk-free rate the norm took, in % }
 * }
 */
export function current() {
  const version = inputs.currentVersion();
  if (memo && memo.version === version) return memo;
  const edits = inputs.heldEdits();
  const shared = inputs.sharedValues();
  const types = Object.fromEntries(D.AVERAGE_OF.map(type => [type, inputs.typeValues(type)]));
  const settings = Object.fromEntries([...D.AVERAGE_OF, D.AVERAGE_TYPE]
    .map(type => [type, inputs.engineSettings(type)]));
  const lines = {};
  for (const type of D.AVERAGE_OF) lines[type] = typeLine(type, settings[type], edits);
  const legs = D.AVERAGE_OF.map(type => lines[type].values);
  lines[D.AVERAGE_TYPE] = { inputs: lines[D.AVERAGE_OF[0]].inputs, values: meanLine(legs), legs };
  const years = [...lines[D.AVERAGE_OF[0]].inputs.years];
  const norm = normByYear(shared, edits);
  memo = {
    version, years, lines, norm: years.map(year => norm[year] ?? 0),
    inputs: { edits, shared, types, changed: inputs.anyChanged() },
    settings,
    riskFree: D.riskFreeInUse(shared.rfSeries, rfShift(shared, edits)),
  };
  return memo;
}

/**
 * A tab's line (a type's, or the average's) on the inputs of the results
 * given, with some of its settings changed (change: { ltv: 0.5 }, say) and the
 * engine's numbers changed by ask(frame): a question about an input, which
 * leaves nothing behind. On the average's tab each of the three types keeps
 * its own loan share, holding period and rate spread; change reaches the
 * shared settings only.
 */
export function lineOn(results, type, change = null, ask = null) {
  const settings = change ? { ...results.settings[type], ...change } : results.settings[type];
  const { edits, types } = results.inputs;
  if (type === D.AVERAGE_TYPE) return averageLine(settings, edits, t => types[t], ask);
  return typeLine(type, settings, edits, ask);
}

/** The three types' lines and the average's, by type: values only. */
export function typeValues(snapshot = current()) {
  return Object.fromEntries(D.AVERAGE_OF.map(type => [type, snapshot.lines[type].values]));
}

/** A type's line by year, finite values only: { year: value }. */
export function lineByYear(type, snapshot = current()) {
  const { inputs: frame, values } = snapshot.lines[type];
  const out = {};
  frame.years.forEach((year, i) => { if (Number.isFinite(values[i])) out[year] = values[i]; });
  return out;
}

/** The norm by year, where there is one: { year: value }. */
export function normOf(snapshot = current()) {
  const out = {};
  snapshot.years.forEach((year, i) => {
    const value = snapshot.norm[i];
    if (Number.isFinite(value) && value !== 0) out[year] = value;
  });
  return out;
}

// ---------------------------------------------------------------------------
// Handing the results out.
//
// The page decides when the results are handed out (the scheduler in
// js/main.js), and draws its chart and cards itself; any other view that
// shows results listens here, and is told each time with the results as they
// stand. A view that is hidden does nothing until it is shown again.

const views = new Set();
let handedOut = null;

/** fn(results) runs each time the page hands the results out. */
export function onPublish(fn) {
  views.add(fn);
  return () => views.delete(fn);
}

/** The results given (those as they stand by default), handed to every view that listens. */
export function publish(results = current()) {
  handedOut = results;
  views.forEach(fn => fn(results));
  return results;
}

/**
 * The results the page shows: the ones last handed out, which in a drag may be
 * a step behind the inputs; those as they stand before anything was handed out.
 */
export function shown() {
  return handedOut || current();
}

// The lines as a fresh page draws them, worked out once per type.
const references = {};

/**
 * A type's line and the norm at the defaults, with no edits: the dashed
 * reference the live line is read against, and the cards' change against it.
 * { irr: [...], capm: [...] } over the chart's years.
 */
export function reference(type) {
  if (references[type]) return references[type];
  const lineOf = t => typeLine(t, inputs.defaultSettings(t), {});
  let irr;
  let years;
  if (type === D.AVERAGE_TYPE) {
    const legs = D.AVERAGE_OF.map(lineOf);
    irr = meanLine(legs.map(leg => leg.values));
    years = legs[0].inputs.years;
  } else {
    const line = lineOf(type);
    irr = line.values;
    years = line.inputs.years;
  }
  const norm = {};
  for (const row of D.requiredReturns(inputs.SHARED_DEFAULTS.beta, inputs.SHARED_DEFAULTS.liqPremium,
    null, null, D.DEFAULT_RF_SERIES)) norm[row.year] = row.value;
  const capm = years.map(year => (norm[year] !== undefined ? norm[year] : null));
  references[type] = { irr, capm };
  return references[type];
}
