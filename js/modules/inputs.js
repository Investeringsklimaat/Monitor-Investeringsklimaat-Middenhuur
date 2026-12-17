// inputs.js - ModelInputs: every model input the reader can change, held once.
//
// Three kinds, each with an address:
//
//   year:<param>:<year>  a per-year value of one of the five series the curve
//                        editor shows (dataset.js PARAMS). Only a departure
//                        from the published value is held; a year without one
//                        reads as published.
//   type:<type>:<key>    an investor type's own loan share, mortgage spread or
//                        holding period (the Investor group), kept for each of
//                        the three types apart; the average has none of its own.
//   shared:<key>         a setting every type shares: the Model group
//                        (operating costs, the rent surcharge on CPB, long-term
//                        inflation, the CPB-based growth switch, beta, the
//                        liquidity premium, whether the risk-free rate follows
//                        the mortgage rate) and, from the Data tab, which
//                        risk-free series the norm is drawn with.
//
// Every place that changes an input writes it here by its address (change),
// and every place that shows one reads it here (value). A change is normalised
// first (limits and steps from one table each: SPECS below for the settings,
// dataset.js PARAMS for the per-year series), bumps the version, and is
// announced once to whoever listens, with where it came from (source) and how
// far it has got (phase: 'move' for one step of a drag still going on, 'done'
// for a finished edit, none for a change that may be followed by more within
// the same frame, such as a slider's). The page decides from that when to
// recalculate (js/main.js); nothing here calculates.
//
// Every value is held in the unit the engine calculates with: a share, not a
// percentage, for the settings; the data's own unit for a per-year value.

import * as D from './dataset.js';

// How a setting is shown: `factor` from the engine's unit to the shown one,
// the limits and the step in the shown unit, the decimals it is written with.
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
const RETURN_KEYS = ['opCost', 'rentSpread', 'longtermInflation', 'useCpbExit'];
const NORM_KEYS = ['beta', 'liqPremium', 'rfFollowsMortgage'];
const SHARED_KEYS = [...RETURN_KEYS, ...NORM_KEYS];
// Shared too, but set on the Data tab, not in the Model group.
const SERIES_KEYS = ['rfSeries'];
const SETTABLE = [...SHARED_KEYS, ...SERIES_KEYS];

// The per-year series, as dataset.js knows them.
export const YEAR_PARAMS = Object.keys(D.PARAMS);

// The one table of the shared settings' defaults. A type's own defaults are
// the data's (dataset.js investorDcfSettings).
export const SHARED_DEFAULTS = Object.freeze({
  opCost: 0.23, rentSpread: 0.01, longtermInflation: 0.022, useCpbExit: true,
  beta: 0.63, liqPremium: 0.25, rfFollowsMortgage: true,
  rfSeries: D.DEFAULT_RF_SERIES,
});

const near = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-9;

// A setting as the shown unit rounds it, back in the engine's unit, inside its
// limits. A switch is a plain true or false. The rounded figure is divided
// once, by a whole power of ten, so the result is the double nearest the
// decimal it stands for: 2.2% is 0.022 exactly as written in the defaults,
// not 2.2 / 100 (0.022000000000000002).
function normalise(key, value) {
  const spec = SPECS[key];
  if (!spec) return value;
  if (spec.kind === 'switch') return Boolean(value);
  if (spec.kind === 'choice') return spec.options.includes(value) ? value : null;
  const shown = Number(value) * spec.factor;
  if (!Number.isFinite(shown)) return null;
  const clamped = Math.min(spec.max, Math.max(spec.min, shown));
  const scale = Math.pow(10, spec.decimals);
  return Math.round(clamped * scale) / (scale * spec.factor);
}

// A type's own three at its defaults.
export function typeDefaults(type) {
  const own = D.investorDcfSettings(type);
  return { ltv: own.ltv, mortgage_spread: own.mortgage_spread, period: own.period };
}

/**
 * Every input at its default, in the form results.js keeps the inputs a result
 * was worked out with: { edits, shared, types, changed }.
 */
export function defaultInputs() {
  return { edits: {}, shared: { ...SHARED_DEFAULTS },
    types: Object.fromEntries(D.AVERAGE_OF.map(type => [type, typeDefaults(type)])), changed: false };
}

/** The settings a type's tab opens on: its own defaults and the shared ones. */
export function defaultSettings(type) {
  const own = typeDefaults(type);
  return {
    ltv: own.ltv, opCost: SHARED_DEFAULTS.opCost, period: own.period,
    rentSpread: SHARED_DEFAULTS.rentSpread, longtermInflation: SHARED_DEFAULTS.longtermInflation,
    mortgageSpread: own.mortgage_spread, useCpbExit: SHARED_DEFAULTS.useCpbExit,
  };
}

let shared = { ...SHARED_DEFAULTS };
let perType = {};
// The per-year departures from the published data: { param: { year: value } }
let yearEdits = {};
let version = 0;
const listeners = new Set();

function typeEntry(type) {
  if (!perType[type]) perType[type] = typeDefaults(type);
  return perType[type];
}

// ---------------------------------------------------------------------------
// Addresses.

export const address = {
  year: (param, year) => `year:${param}:${year}`,
  type: (type, key) => `type:${type}:${key}`,
  shared: key => `shared:${key}`,
};

function parse(addr) {
  const [kind, a, b] = String(addr).split(':');
  if (kind === 'year' && D.PARAMS[a]) {
    const year = parseInt(b, 10);
    if (Number.isFinite(year)) return { kind, param: a, year: String(year) };
  }
  if (kind === 'type' && D.AVERAGE_OF.includes(a) && TYPE_KEYS.includes(b)) return { kind, type: a, key: b };
  if (kind === 'shared' && SETTABLE.includes(a)) return { kind, key: a };
  return null;
}

function parsed(addr) {
  const at = parse(addr);
  if (!at) throw new Error(`Not a model input: ${addr}`);
  return at;
}

// The published per-year series, read from the data once per reading of it.
let publishedFor = null;
let publishedCache = {};
function publishedYears(param) {
  if (publishedFor !== D.data()) { publishedFor = D.data(); publishedCache = {}; }
  if (!publishedCache[param]) publishedCache[param] = D.publishedSeries(param) || {};
  return publishedCache[param];
}

function publishedYear(param, year) {
  const value = publishedYears(param)[String(year)];
  return value === undefined || value === null ? undefined : Number(value);
}

/** The value an input has with nothing changed: published, or its default. */
export function published(addr) {
  const at = parsed(addr);
  if (at.kind === 'year') return publishedYear(at.param, at.year);
  if (at.kind === 'type') return typeDefaults(at.type)[at.key];
  return SHARED_DEFAULTS[at.key];
}

/** The value an input has now. */
export function value(addr) {
  const at = parsed(addr);
  if (at.kind === 'year') {
    const held = (yearEdits[at.param] || {})[at.year];
    return held !== undefined ? held : publishedYear(at.param, at.year);
  }
  if (at.kind === 'type') return typeValues(at.type)[at.key];
  return shared[at.key];
}

// One input set to raw; whether it changed. A per-year value equal to the
// published one is no edit and is dropped, as is one outside the series'
// limits or for a year the data has no value for; raw null drops the edit.
function put(addr, raw) {
  const at = parsed(addr);
  if (at.kind === 'shared') {
    const next = normalise(at.key, raw);
    if (next === null || next === shared[at.key]) return false;
    shared[at.key] = next;
    return true;
  }
  if (at.kind === 'type') {
    const next = normalise(at.key, raw);
    const entry = typeEntry(at.type);
    if (next === null || near(next, entry[at.key])) return false;
    entry[at.key] = next;
    return true;
  }
  const held = yearEdits[at.param] || {};
  const had = held[at.year];
  const drop = () => {
    if (had === undefined) return false;
    delete held[at.year];
    if (!Object.keys(held).length) delete yearEdits[at.param];
    return true;
  };
  if (raw === null || raw === undefined) return drop();
  const next = Number(raw);
  if (!D.withinLimits(at.param, next)) return false;
  const was = publishedYear(at.param, at.year);
  if (was === undefined || Math.abs(next - was) <= 1e-9) return drop();
  if (had === next) return false;
  held[at.year] = next;
  yearEdits[at.param] = held;
  return true;
}

function announce(addrs, meta = {}) {
  version += 1;
  const one = addrs.length === 1 ? parse(addrs[0]) : null;
  const change = {
    addrs,
    version,
    source: meta.source || null,
    phase: meta.phase || null,
    // The per-year series among them
    params: [...new Set(addrs.map(parse).filter(at => at && at.kind === 'year').map(at => at.param))],
    // As before: the key and type of a single setting; null for anything else
    key: one && one.kind !== 'year' ? one.key : null,
    type: one && one.kind === 'type' ? one.type : null,
  };
  listeners.forEach(fn => fn(change));
}

/**
 * Set inputs by address: changes is { address: value } or a list of
 * [address, value]. Announced once, when anything changed. meta: { source,
 * phase }. Gives whether anything changed.
 */
export function change(changes, meta = {}) {
  const entries = Array.isArray(changes) ? changes : Object.entries(changes);
  const done = [];
  for (const [addr, raw] of entries) if (put(addr, raw)) done.push(addr);
  if (done.length) announce(done, meta);
  return done.length > 0;
}

/** One input set by address; see change. */
export function write(addr, raw, meta = {}) {
  return change([[addr, raw]], meta);
}

/** Call fn(change) after every change: { addrs, version, source, phase, params, key, type }. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A number that goes up with every change. */
export function currentVersion() {
  return version;
}

// The addresses within scope that hold something other than their default:
// 'all', a kind ('year', 'type', 'shared'), a series or a type ('year:<param>',
// 'type:<type>'), or one address.
function changedWithin(scope) {
  const [kind, a, b] = String(scope).split(':');
  const out = [];
  if (kind === 'all' || kind === 'year') {
    for (const [param, held] of Object.entries(yearEdits)) {
      if (a && param !== a) continue;
      for (const year of Object.keys(held)) {
        if (!b || String(parseInt(b, 10)) === year) out.push(address.year(param, year));
      }
    }
  }
  if (kind === 'all' || kind === 'type') {
    for (const type of D.AVERAGE_OF) {
      if (a && type !== a) continue;
      for (const key of TYPE_KEYS) {
        if ((!b || b === key) && isChanged(key, type)) out.push(address.type(type, key));
      }
    }
  }
  if (kind === 'all' || kind === 'shared') {
    for (const key of SETTABLE) {
      if ((!a || a === key) && isChanged(key)) out.push(address.shared(key));
    }
  }
  return out;
}

/** Whether anything within scope (see changedWithin) is away from its default. */
export function changedAt(scope) {
  return changedWithin(scope).length > 0;
}

// The given addresses back on their defaults, announced once.
function restoreAll(addrs, meta) {
  return change(addrs.map(addr => {
    const at = parse(addr);
    return [addr, at.kind === 'year' ? null : published(addr)];
  }), meta);
}

/** Everything within scope back on its default, announced once. */
export function restore(scope, meta = {}) {
  return restoreAll(changedWithin(scope), meta);
}

// ---------------------------------------------------------------------------
// The settings, as the Investor and Model groups and the engine read them.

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
export function set(key, value, meta = {}) {
  if (!SETTABLE.includes(key)) throw new Error(`Not a shared setting: ${key}`);
  return write(address.shared(key), value, meta);
}

/** Set one of a type's own three; announced only when it changes. */
export function setType(type, key, value, meta = {}) {
  if (!D.AVERAGE_OF.includes(type) || !TYPE_KEYS.includes(key)) {
    throw new Error(`Not a per-type setting: ${type} ${key}`);
  }
  return write(address.type(type, key), value, meta);
}

/** Whether a setting is away from its default. */
export function isChanged(key, type = null) {
  if (type) return D.AVERAGE_OF.includes(type) && !near(typeValues(type)[key], typeDefaults(type)[key]);
  const value = shared[key];
  return typeof value === 'boolean' || typeof value === 'string'
    ? value !== SHARED_DEFAULTS[key] : !near(value, SHARED_DEFAULTS[key]);
}

function typeChanged(type) {
  return TYPE_KEYS.some(key => isChanged(key, type));
}

export function investorChanged() {
  return D.AVERAGE_OF.some(typeChanged);
}

export function modelChanged() {
  return SHARED_KEYS.some(key => isChanged(key));
}

/** Whether a per-year series (or, without one, any) holds an edit. */
export function yearChanged(param = null) {
  return param ? Boolean(yearEdits[param]) : Object.keys(yearEdits).length > 0;
}

/** Whether anything at all is away from its default. */
export function anyChanged() {
  return groupsChanged() || SERIES_KEYS.some(key => isChanged(key));
}

// The three groups under the chart: Market (the per-year series), Investor
// (each type's own three) and Model (the shared settings it shows). The
// risk-free series is not among them: it is chosen, and set back, with its
// switch on the Data tab.

/** Whether anything in the three groups is away from its default. */
export function groupsChanged() {
  return yearChanged() || investorChanged() || modelChanged();
}

/**
 * Everything in the three groups back on its default, announced once
 * (Restore defaults). The risk-free series chosen on the Data tab stays.
 */
export function restoreGroups(meta = {}) {
  return restoreAll([...changedWithin('year'), ...changedWithin('type'),
    ...SHARED_KEYS.filter(key => isChanged(key)).map(address.shared)], meta);
}

/** One setting back on its default. */
export function reset(key, type = null, meta = {}) {
  return type ? setType(type, key, typeDefaults(type)[key], meta)
    : set(key, SHARED_DEFAULTS[key], meta);
}

/**
 * The settings the engine takes for a type: the shared ones and its own. The
 * average's tab gets the defaults as its own; its line is the mean of the three
 * types, each on its own settings.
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

// ---------------------------------------------------------------------------
// The per-year series.

/** The per-year edits in the form dataset.js takes: { param: { modified: { year: value } } }. */
export function heldEdits() {
  const out = {};
  for (const [param, held] of Object.entries(yearEdits)) out[param] = { modified: { ...held } };
  return D.cleanEdits(out);
}

/** The series that hold an edit, by name. */
export function editedParams() {
  return Object.keys(yearEdits).sort();
}

/**
 * One series over the given years: the published values (0 where the data has
 * none) and the values in force.
 */
export function yearSeries(param, years) {
  const held = yearEdits[param] || {};
  const pub = years.map(year => {
    const v = publishedYear(param, year);
    return Number.isFinite(v) ? v : 0;
  });
  const values = years.map((year, i) => (held[String(year)] !== undefined ? held[String(year)] : pub[i]));
  return { param, years: [...years], values, published: pub };
}

/**
 * A series' values for the given years written in one change: a value equal
 * to the published one drops the year's edit.
 */
export function setYears(param, years, values, meta = {}) {
  if (!D.PARAMS[param]) throw new Error(`Not a per-year series: ${param}`);
  return change(years.map((year, i) => [address.year(param, year), values[i]]), meta);
}

/**
 * A series' edits replaced by exactly the years given: every other year of it
 * goes back to published, and a value outside its limits is no edit.
 */
export function replaceYears(param, years, values, meta = {}) {
  if (!D.PARAMS[param]) throw new Error(`Not a per-year series: ${param}`);
  const given = {};
  years.forEach((year, i) => {
    if (i >= values.length) return;
    const y = parseInt(year, 10);
    if (Number.isFinite(y)) given[String(y)] = D.withinLimits(param, values[i]) ? Number(values[i]) : null;
  });
  const entries = Object.keys(yearEdits[param] || {}).filter(year => !(year in given))
    .map(year => [address.year(param, year), null]);
  for (const [year, v] of Object.entries(given)) entries.push([address.year(param, year), v]);
  return change(entries, meta);
}
