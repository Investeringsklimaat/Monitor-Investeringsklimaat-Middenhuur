// api.js - The chart's numbers and the editor's series, worked out from the
// files under data/ (dataset.js) with the engine (engine.js), on the model
// inputs as they stand (inputs.js, which holds the per-year edits as well).
//
// A reload starts again from the published data.

import * as D from './dataset.js';
import * as engine from './engine.js';
import * as inputs from './inputs.js';

// ---------------------------------------------------------------------------
// The per-year edits, as held by the model inputs.

export function heldEdits() {
  return inputs.heldEdits();
}

export function clearEdits() {
  inputs.restore('year');
}

export function editedParams() {
  return inputs.editedParams();
}

// ---------------------------------------------------------------------------
// The chart's numbers.

function settingsOf(ltv, opCost, period, rentSpread, longtermInflation, mortgageSpread, useCpbExit) {
  return { ltv, opCost, period, rentSpread, longtermInflation, mortgageSpread, useCpbExit };
}

/**
 * The return per entry year, as the chart draws it.
 *
 * A year the engine cannot price has no return: it is null, which the chart
 * leaves open and the Data tab gives as a dash.
 */
function irrPayload(years, values) {
  return { irr_values: values, years: [...years] };
}

// Each type's own loan share, holding period and rate spread as they stand in
// the model inputs; setTypeSettings(null) puts every type on its defaults.
let ownSettings = type => inputs.typeValues(type);

export function setTypeSettings(read) {
  ownSettings = read || (type => D.investorDcfSettings(type));
}

/**
 * The return per entry year for one set of settings, on the edits in force.
 *
 * ask, when given, changes the engine's numbers before the return is worked out
 * from them: a question about an input, which leaves nothing behind.
 */
export function irrCurve(settings, investorType, ask = null) {
  if (investorType === D.AVERAGE_TYPE) return averageCurve(settings, ask);
  const frame = D.engineInputs(investorType, inputs.heldEdits());
  if (ask) ask(frame);
  const values = engine.curve(frame, settings);
  return { inputs: frame, values };
}

/**
 * The average return per entry year across the three investor types.
 *
 * Equal weights: the plain mean of the three lines. Each type keeps its own
 * loan share, rate spread and holding period — the three columns of the
 * Investor group — as the reader set them, and takes the settings shared
 * between the types (operating costs, the rent spread, the long-term
 * inflation, the exit basis) and the per-year edits as they stand now. So the
 * line is always the mean of the three lines the type tabs draw.
 *
 * A year one of the three cannot be priced in has no average. `legs` carries
 * the three lines themselves, which the average's tab draws its dot cloud
 * around — the three types' dots together.
 */
export function averageCurve(settings, ask = null) {
  const legs = D.AVERAGE_OF.map(type => {
    const own = ownSettings(type);
    return irrCurve({ ...settings, ltv: own.ltv, period: own.period,
      mortgageSpread: own.mortgage_spread }, type, ask);
  });
  const frame = legs[0].inputs;
  const values = frame.years.map((_, i) => {
    const each = legs.map(leg => leg.values[i]);
    if (!each.every(Number.isFinite)) return null;
    return each.reduce((a, b) => a + b, 0) / each.length;
  });
  return { inputs: frame, values, legs: legs.map(leg => leg.values) };
}

/**
 * The CAPM norm per year.
 *
 * The norm is the property's own required return, so it does not follow the
 * loan.
 *
 * rfFollowsMortgage, on by default, moves the risk-free rate of a year by
 * whatever the reader moved that year's mortgage rate by, so the norm answers a
 * change in the rate instead of standing still. Off, the published risk-free
 * series stands as it is. With nothing edited the two are the same figure.
 *
 * rfSeries is the risk-free series the norm is drawn with, 'published' (the
 * default) or 'bond' (the government bond yield); the shift above moves
 * whichever is chosen.
 */
export async function calculateRequiredReturn(beta, liqPremium, rfFollowsMortgage = true,
  rfSeries = D.DEFAULT_RF_SERIES) {
  const shift = rfFollowsMortgage ? D.mortgageRateShift(inputs.heldEdits()) : null;
  const rows = D.requiredReturns(beta, liqPremium, null, shift, rfSeries);
  return {
    required_return_values: rows.map(row => (Number.isFinite(row.value) ? row.value : 0)),
    years: rows.map(row => row.year),
  };
}

// ---------------------------------------------------------------------------
// The per-year editor.

/** The published series and the values in force, per year, for one parameter. */
export async function getParameterData(param) {
  const spec = D.PARAMS[param];
  if (!spec) return { error: `Unsupported parameter: ${param}` };
  // Every parameter is drawn over the same years: the ones the table holds.
  const years = D.frame().map(row => row.Year);
  const series = inputs.yearSeries(param, years);
  return { years, values: series.values, original: series.published, unit: spec.unit };
}

/**
 * Per-year values of a parameter as its edits — the years given and no others
 * — and the chart's numbers after them.
 */
export async function applyParameterChanges(param, years, values, ltv, opCost, period,
  rentSpread = inputs.SHARED_DEFAULTS.rentSpread,
  longtermInflation = inputs.SHARED_DEFAULTS.longtermInflation,
  mortgageSpread = D.investorDcfSettings(null).mortgage_spread,
  useCpbExit = true, investorType = null) {
  if (!D.PARAMS[param]) return { error: `Unsupported parameter: ${param}` };
  inputs.replaceYears(param, years, values, { source: 'editor' });

  // Through irrCurve, so the average's tab is answered with the average here
  // too and not with a type-less curve.
  const { inputs: frame, values: curve } = irrCurve(
    settingsOf(ltv, opCost, period, rentSpread, longtermInflation, mortgageSpread, useCpbExit),
    investorType);

  return irrPayload(frame.years, curve);
}

/**
 * Everything back to the published data and the type's own defaults.
 *
 * The norm comes back with the published beta and liquidity premium, which is
 * the norm the page opens on. The edits are gone, so the risk-free rate is the
 * published one whether or not it is set to follow the mortgage rate, and the
 * series is the published one again.
 */
export async function resetToDefaults(investorType = null) {
  clearEdits();
  const { inputs: frame, values } = irrCurve(inputs.defaultSettings(investorType), investorType);
  const norm = D.requiredReturns(inputs.SHARED_DEFAULTS.beta, inputs.SHARED_DEFAULTS.liqPremium, null);
  return {
    ...irrPayload(frame.years, values),
    required_return_values: norm.map(row => (Number.isFinite(row.value) ? row.value : 0)),
  };
}
