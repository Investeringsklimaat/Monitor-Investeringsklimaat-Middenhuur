// inputs.js - The one state of every setting the reader can change outside the
// per-year editor.
//
// Two kinds. The shared settings (the Model group: operating costs, the rent
// surcharge on CPB, long-term inflation, the CPB-based growth switch, beta, the
// liquidity premium and whether the risk-free rate follows the mortgage rate)
// hold for every investor type. The per-type settings (the Investor group: loan
// share, mortgage spread, holding period) are kept for each of the three types
// apart, and kept when the reader switches tabs; the average has none of its own.
// One more shared choice sits outside the groups, on the Data tab: which
// risk-free series the norm is drawn with (rfSeries, 'adjusted' or 'original').
//
// Every value is held in the unit the engine calculates with (a share, not a
// percentage). SPECS says how each is shown, its limits and its step, which are
// the ones the old DCF panel had. Every change is announced at once to whoever
// listens (onChange): there is no draft.

import * as D from './dataset.js';

// How a value is shown: `factor` from the engine's unit to the shown one, the
// limits and the step in the shown unit, the decimals it is written with.
export const SPECS = {
  // Per type
  ltv: { factor: 100, min: 0, max: 90, step: 1, decimals: 0, unit: '%' },
  mortgage_spread: { factor: 100, min: -1, max: 5, step: 0.01, decimals: 2, unit: '%' },
  period: { factor: 1, min: 5, max: 30, step: 1, decimals: 0, unit: 'years' },
  // Shared: expected return
  opCost: { factor: 100, min: 10, max: 50, step: 1, decimals: 0, unit: '%' },
  rentSpread: { factor: 100, min: -2, max: 15, step: 0.1, decimals: 1, unit: '%' },
  longtermInflation: { factor: 100, min: 0.5, max: 10, step: 0.1, decimals: 1, unit: '%' },
  useCpbExit: { kind: 'switch' },
  // Shared: required return (the liquidity premium is held in points, as the
  // data holds it)
  beta: { factor: 1, min: 0.3, max: 1, step: 0.01, decimals: 2, unit: '' },
  liqPremium: { factor: 1, min: 0, max: 1, step: 0.01, decimals: 2, unit: '%' },
  rfFollowsMortgage: { kind: 'switch' },
  // The risk-free series the norm is drawn with, chosen on the Data tab
  rfSeries: { kind: 'choice', options: D.RF_SERIES },
};

export const TYPE_KEYS = ['ltv', 'mortgage_spread', 'period'];
export const RETURN_KEYS = ['opCost', 'rentSpread', 'longtermInflation', 'useCpbExit'];
export const NORM_KEYS = ['beta', 'liqPremium', 'rfFollowsMortgage'];
export const SHARED_KEYS = [...RETURN_KEYS, ...NORM_KEYS];
// Shared too, but not in the Model group: its reset leaves them be.
export const SERIES_KEYS = ['rfSeries'];
const SETTABLE = [...SHARED_KEYS, ...SERIES_KEYS];

export const SHARED_DEFAULTS = Object.freeze({
  opCost: 0.23, rentSpread: 0.01, longtermInflation: 0.022, useCpbExit: true,
  beta: 0.63, liqPremium: 0.25, rfFollowsMortgage: true,
  rfSeries: D.DEFAULT_RF_SERIES,
});

const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;

// A value as the shown unit rounds it, back in the engine's unit, inside its
// limits. A switch is a plain true or false.
export function normalise(key, value) {
  const spec = SPECS[key];
  if (!spec) return value;
  if (spec.kind === 'switch') return Boolean(value);
  if (spec.kind === 'choice') return spec.options.includes(value) ? value : null;
  const shown = Number(value) * spec.factor;
  if (!Number.isFinite(shown)) return null;
  const clamped = Math.min(spec.max, Math.max(spec.min, shown));
  const scale = Math.pow(10, spec.decimals);
  return Math.round(clamped * scale) / scale / spec.factor;
}

// A type's own three at its defaults.
export function typeDefaults(type) {
  const own = D.investorDcfSettings(type);
  return { ltv: own.ltv, mortgage_spread: own.mortgage_spread, period: own.period };
}

let shared = { ...SHARED_DEFAULTS };
let perType = {};
const listeners = new Set();

function typeEntry(type) {
  if (!perType[type]) perType[type] = typeDefaults(type);
  return perType[type];
}

function announce(change) {
  listeners.forEach(fn => fn(change));
}

/** Call fn({ key, type }) after every change; type is null for a shared value. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A shared value. */
export function get(key) {
  return shared[key];
}

/** All shared values. */
export function sharedValues() {
  return { ...shared };
}

/** A type's own three (shares and years). The average has the defaults. */
export function typeValues(type) {
  if (!D.AVERAGE_OF.includes(type)) return typeDefaults(type);
  return { ...typeEntry(type) };
}

/** Set a shared value; announced only when it changes. */
export function set(key, value) {
  if (!SETTABLE.includes(key)) throw new Error(`Not a shared setting: ${key}`);
  const next = normalise(key, value);
  if (next === null || next === shared[key]) return false;
  shared[key] = next;
  announce({ key, type: null });
  return true;
}

/** Set one of a type's own three; announced only when it changes. */
export function setType(type, key, value) {
  if (!D.AVERAGE_OF.includes(type) || !TYPE_KEYS.includes(key)) {
    throw new Error(`Not a per-type setting: ${type} ${key}`);
  }
  const next = normalise(key, value);
  const entry = typeEntry(type);
  if (next === null || near(next, entry[key])) return false;
  entry[key] = next;
  announce({ key, type });
  return true;
}

export function defaultOf(key, type = null) {
  return type ? typeDefaults(type)[key] : SHARED_DEFAULTS[key];
}

/** Whether a value is away from its default. */
export function isChanged(key, type = null) {
  if (type) return D.AVERAGE_OF.includes(type) && !near(typeValues(type)[key], typeDefaults(type)[key]);
  const value = shared[key];
  return typeof value === 'boolean' || typeof value === 'string'
    ? value !== SHARED_DEFAULTS[key] : !near(value, SHARED_DEFAULTS[key]);
}

export function typeChanged(type) {
  return TYPE_KEYS.some(key => isChanged(key, type));
}

export function investorChanged() {
  return D.AVERAGE_OF.some(typeChanged);
}

export function modelChanged() {
  return SHARED_KEYS.some(key => isChanged(key));
}

export function anyChanged() {
  return investorChanged() || modelChanged() || SERIES_KEYS.some(key => isChanged(key));
}

/** One value back on its default. */
export function reset(key, type = null) {
  return type ? setType(type, key, typeDefaults(type)[key]) : set(key, SHARED_DEFAULTS[key]);
}

/**
 * Every value back on its default, announced once (key null) so the page
 * recalculates once.
 */
export function resetAll() {
  const changed = anyChanged();
  shared = { ...SHARED_DEFAULTS };
  perType = {};
  if (changed) announce({ key: null, type: null });
  return changed;
}

/**
 * The settings the engine takes for a type: the shared ones and its own. The
 * average's tab gets the defaults as its own; its line is the mean of the three
 * types, each on its own settings (api.js).
 */
export function engineSettings(type) {
  const own = typeValues(type);
  return {
    ltv: own.ltv,
    period: own.period,
    mortgageSpread: own.mortgage_spread,
    opCost: shared.opCost,
    rentSpread: shared.rentSpread,
    longtermInflation: shared.longtermInflation,
    useCpbExit: shared.useCpbExit,
  };
}
