// data-registry.js - What the Data tab draws, read from the same files the
// engine reads.
//
// Two tables. "Values per year" is every series the model reads, with its
// publisher and what kind of figure each year's value is. "Investor types" puts
// the types side by side for one purchase year: only the inputs that differ
// between them, then each type's return and the norm, and under a value that
// differs from the first type, what that one input does to that type's return.

import * as D from './dataset.js';
import { SHARED_DEFAULTS } from './inputs.js';
import { typeLine } from './results.js';

// A status says what kind of published figure a value is. A value with no
// public source carries no status and no source line.
const STATUSES = ['actual', 'forecast', 'estimate'];

const round10 = v => Number(Number(v).toFixed(10));
const isNum = v => v !== null && v !== undefined && Number.isFinite(Number(v));

function yearRange() {
  const [first, last] = D.data().registry.years;
  const out = [];
  for (let year = first; year <= last; year++) out.push(year);
  return out;
}

/** {year: stored value} for one series, read from where the engine reads it. */
function storedValues(spec) {
  const store = spec.store;
  const d = D.data();
  if (store.kind === 'series') {
    const out = {};
    for (const [year, value] of Object.entries(d.series[store.key] || {})) {
      if (isNum(value)) out[Math.trunc(Number(year))] = Number(value);
    }
    return out;
  }
  if (store.kind === 'monthly') {
    const rows = store.file === 'nl_bond_10y.json' ? d.bond
      : store.file === 'mortgage_rates_all.json' ? d.mortgageAll : d.mortgageNew;
    return D.monthlyToYearly(rows, store.field);
  }
  const rows = store.file === 'mkt.json' ? d.market
    : store.file === 'avg_property_prices.json' ? d.prices
      : store.file === 'prop_price_growth.json' ? d.priceGrowth
        : store.file === 'rent_growth.json' ? d.rentGrowth : d.cpi;
  const out = {};
  for (const row of rows || []) {
    const year = row[store.year_field];
    if (year === null || year === undefined || !isNum(row[store.field])) continue;
    out[Math.trunc(Number(year))] = Number(row[store.field]);
  }
  return out;
}

/** {year: value in the unit the table shows}. */
function seriesValues(spec) {
  const scale = spec.scale ?? 1;
  const out = {};
  for (const [year, value] of Object.entries(storedValues(spec))) {
    out[Number(year)] = round10(Number(value) * scale);
  }
  return out;
}

function statusOf(spec, year) {
  return (spec.status || {})[String(year)] ?? spec.default_status ?? 'actual';
}

// The rows of the two risk-free series: the risk-free rate and the Dutch
// 10-year government bond yield
const RF_ROWS = { rf: 'published', bond_10y: 'bond' };

// Which risk-free series is in force, as the reader has chosen it.
function rfSeries() {
  const now = live && live.inputs ? live.inputs() : null;
  const chosen = now && now.shared ? now.shared.rfSeries : null;
  return D.RF_SERIES.includes(chosen) ? chosen : D.DEFAULT_RF_SERIES;
}

// The per-year edits of the Market group, by the registry row they change, in
// the unit the row shows: the inflation is edited as a share, shown in %.
const EDITED_ROWS = { property_price: 1, monthly_rent: 1, mortgage_rate: 1, cpb_inflation: 100,
  transfer_tax: 1 };

// {year: value in use} for a row the reader has changed, in the row's unit, or
// null where nothing of it is changed: an edit in the Market group; the
// risk-free rate in force moved with an edited mortgage rate while it follows
// it; beta and the liquidity premium of the Model group, which the norm takes
// in every year.
function liveSeriesValues(spec, values, years, chosen) {
  const now = live && live.inputs ? live.inputs() : null;
  if (!now) return null;
  const { edits = {}, shared = {} } = now;
  const out = {};
  const put = (year, value) => {
    if (!isNum(value)) return;
    const v = round10(Number(value));
    const was = values[year];
    if (was === undefined || was === null || !same(v, was)) out[year] = v;
  };
  if (EDITED_ROWS[spec.id]) {
    const held = (edits[spec.id] || {}).modified || {};
    for (const [year, value] of Object.entries(held)) put(Number(year), Number(value) * EDITED_ROWS[spec.id]);
  } else if (RF_ROWS[spec.id] && RF_ROWS[spec.id] === chosen && shared.rfFollowsMortgage) {
    // On the rate the norm takes, as requiredReturns() moves it
    const rates = D.riskFreeRates(chosen);
    const shift = D.mortgageRateShift(edits);
    for (const [year, points] of Object.entries(shift)) {
      if (isNum(values[year]) && isNum(rates[year])) put(Number(year), Number(rates[year]) + Number(points));
    }
  } else if (spec.id === 'beta' || spec.id === 'liq') {
    const value = shared[spec.id === 'beta' ? 'beta' : 'liqPremium'];
    if (isNum(value)) years.forEach(year => { if (isNum(values[year])) put(year, value); });
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Every series with its values, status and publisher. With `inUse` (the
 * default) a value the reader has changed is the value in use, listed in
 * `edited` by year; without it every value is the published one.
 */
export function registryPayload(inUse = true) {
  const reg = D.data().registry;
  const years = yearRange();
  const chosen = rfSeries();
  const series = reg.series.map(spec => {
    const values = seriesValues(spec);
    const status = {};
    for (const year of years) {
      if (values[year] !== undefined && STATUSES.includes(statusOf(spec, year))) {
        status[String(year)] = statusOf(spec, year);
      }
    }
    const shown = {};
    for (const year of years) shown[String(year)] = values[year] ?? null;
    const edited = {};
    const changed = inUse ? liveSeriesValues(spec, values, years, chosen) : null;
    for (const [year, value] of Object.entries(changed || {})) {
      if (shown[String(year)] === undefined) continue;
      shown[String(year)] = value;
      edited[String(year)] = true;
    }
    const out = { id: spec.id, group: spec.group, label: spec.label, unit: spec.unit,
      decimals: spec.decimals, used: spec.used, source: spec.source || null,
      values: shown, status, edited };
    // The two rows the norm can take its risk-free rate from: the risk-free
    // rate ('published') and the government bond yield ('bond', the same values
    // as D.bondRiskFree), and whether each is in force
    const choice = RF_ROWS[spec.id];
    if (choice) {
      out.rf_choice = choice;
      out.active = choice === chosen;
    }
    return out;
  });
  return { years, groups: reg.groups, series, statuses: [...STATUSES], rfSeries: chosen };
}

// ---------------------------------------------------------------------------
// The types side by side.

const TYPES = D.VISIBLE_TYPES;
const BASE_TYPE = D.DEFAULT_INVESTOR_TYPE;

const GROUPS = [
  { id: 'market', label: { en: 'Dwelling and market', nl: 'Woning en markt' } },
  { id: 'dcf', label: { en: 'DCF settings', nl: 'DCF-instellingen' } },
  { id: 'tax', label: { en: 'Taxes', nl: 'Belastingen' } },
  { id: 'result', label: { en: 'Result', nl: 'Uitkomst' } },
];

// Inputs from the registry that are the same for every type.
const MARKET_SERIES = ['property_price', 'monthly_rent', 'mortgage_rate', 'cpb_inflation',
  'price_growth', 'rent_increase', 'rf', 'erp', 'beta', 'liq'];

// The purchase price as a share of the average price: the engine's own rule
// (engine.js references), no setting the reader can change. The settings with
// a default are the model inputs' (inputs.js SHARED_DEFAULTS).
const PRICE_SHARE = 0.8;

const publishers = () => D.data().publicSources || {};

/** A value with its publisher's name. Only forecast and estimate are marked. */
function cell(value, url = null, status = null, publisher = null) {
  const name = publisher || (url ? (publishers().links || {})[url] : null) || null;
  return { value: value === undefined ? null : value,
    status: status === 'forecast' || status === 'estimate' ? status : null,
    source: name ? { en: name, nl: name } : null };
}

/** A DCF setting, with the publisher named in the type's definitions. */
function settingCell(type, key, value) {
  const entry = (((D.data().investorSettings || {}).settings || {})[type] || {})[key] || {};
  return cell(value, entry.url, null, entry.source);
}

/** Publisher of a tax. */
function taxPublisher(key) {
  const named = ((D.data().investorSettings || {}).taxes || {})[key];
  return typeof named === 'string' ? named : (publishers().taxes || {})[key] || null;
}

// A type's own inputs: its loan share, rate spread and holding period as the
// reader has them (the defaults without a page), and its tax regime.
function typeInputs(type, now = null) {
  const s = D.investorDcfSettings(type);
  const own = (now && now.types && now.types[type]) || {};
  const pick = key => (isNum(own[key]) ? Number(own[key]) : s[key]);
  return { ltv: pick('ltv'), mortgage_spread: pick('mortgage_spread'), period: pick('period'),
    op_cost: s.op_cost ?? SHARED_DEFAULTS.opCost, regime: D.taxRegime(type) };
}

// The settings every type shares, as the reader has them (the defaults without
// a page), and the per-year edits in force.
function sharedInputs(now = null) {
  const shared = (now && now.shared) || {};
  const pick = (key, fallback) => (shared[key] === undefined || shared[key] === null ? fallback : shared[key]);
  return {
    opCost: Number(pick('opCost', SHARED_DEFAULTS.opCost)),
    rentSpread: Number(pick('rentSpread', SHARED_DEFAULTS.rentSpread)),
    longtermInflation: Number(pick('longtermInflation', SHARED_DEFAULTS.longtermInflation)),
    useCpbExit: Boolean(pick('useCpbExit', SHARED_DEFAULTS.useCpbExit)),
    edits: (now && now.edits) || {},
  };
}

/**
 * {year: return in %} for one set of inputs, on the data and the settings in
 * force: the reader's per-year edits and shared settings, so the effects under
 * the cells are the ones of the page as it stands. Worked out on the results'
 * own path (results.js typeLine), with the tax regime of the inputs given.
 */
function irrByYear(inputs, settings = sharedInputs()) {
  const { inputs: frame, values } = typeLine(null, {
    ltv: inputs.ltv, opCost: settings.opCost, period: inputs.period,
    rentSpread: settings.rentSpread, longtermInflation: settings.longtermInflation,
    mortgageSpread: inputs.mortgage_spread, useCpbExit: settings.useCpbExit,
  }, settings.edits, ask => {
    ask.regime = { corporate_tax: (inputs.regime || {}).corporate_tax || {},
      box3_components: (inputs.regime || {}).box3_components || {} };
  });
  const out = {};
  frame.years.forEach((year, i) => { if (Number.isFinite(values[i])) out[year] = values[i]; });
  return out;
}

/** inputs with one row set back to the base type's value. */
function reset(inputs, row, base) {
  const out = { ...inputs };
  if (['ltv', 'mortgage_spread', 'period', 'op_cost'].includes(row)) {
    out[row] = base[row];
  } else if (row === 'corporate_tax') {
    out.regime = { ...(inputs.regime || {}),
      corporate_tax: (base.regime || {}).corporate_tax || {} };
  } else if (row === 'box3') {
    out.regime = { ...(inputs.regime || {}) };
    delete out.regime.box3_components;
  }
  return out;
}

const same = (a, b) => {
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a ?? null) === (b ?? null);
  }
  return Math.abs(Number(a) - Number(b)) < 1e-9;
};

let cache = null;

// What the chart stands at, handed over by the page: returns(type) gives
// {year: return} on the settings and the edits in force, norm() gives
// {year: norm} as drawn, inputs() the reader's edits and settings
// ({ edits, shared, types, changed }). The result rows below are read from it,
// so they follow the chart, and the inputs beside them are the ones those
// results were worked out with; without it all is the published data at each
// type's defaults.
let live = null;

export function setLiveResults(source) {
  live = source || null;
}

/** The comparison for one purchase year. */
export function investorTypesPayload(year) {
  const reg = registryPayload(false);
  const years = reg.years;
  const shown = years.includes(year) ? year : years[years.length - 1];
  const key = String(shown);
  const inputs = {};
  for (const type of TYPES) inputs[type] = typeInputs(type);
  const base = inputs[BASE_TYPE];
  const rows = [];

  const add = (group, id, label, unit, decimals, cells, effect = null) => {
    rows.push({ group, id, label, unit, decimals, cells, effect_row: effect });
  };

  // 1. Dwelling and market: the registry's values for the year.
  const byId = {};
  for (const spec of reg.series) byId[spec.id] = spec;
  for (const id of MARKET_SERIES) {
    const spec = byId[id];
    if (!spec) continue;
    let value = spec.values[key] ?? null;
    let status = spec.status[key] ?? 'actual';
    let url = (spec.source || {}).url;
    let publisher = (publishers().series || {})[id];
    // The risk-free rate of the series chosen: with the bond yield chosen it is
    // the value in force, with the bond yield's publisher (marked as a changed
    // setting below).
    if (id === 'rf' && rfSeries() !== D.DEFAULT_RF_SERIES) {
      const bond = reg.series.find(s => s.store && s.store.file === 'nl_bond_10y.json') || {};
      value = D.riskFreeRates(rfSeries())[shown] ?? value;
      status = 'actual';
      url = (bond.source || {}).url || url;
      publisher = (publishers().series || {})[bond.id] || publisher;
    }
    const cells = {};
    for (const type of TYPES) {
      cells[type] = cell(value, url, status, publisher);
    }
    add('market', id, spec.label, spec.unit, spec.decimals, cells);
  }

  // 2. DCF assumptions
  const pct = v => (v === null || v === undefined ? null : round10(Number(v) * 100));
  const per = fn => Object.fromEntries(TYPES.map(type => [type, fn(type)]));

  add('dcf', 'ltv', { en: 'Loan-to-value (LTV)', nl: 'Loan-to-value (LTV)' }, '%', 0,
    per(t => settingCell(t, 'ltv', pct(inputs[t].ltv))), 'ltv');
  add('dcf', 'mortgage_spread',
    { en: 'Spread on the mortgage rate', nl: 'Opslag op de hypotheekrente' }, '%', 2,
    per(t => settingCell(t, 'mortgage_spread', pct(inputs[t].mortgage_spread))), 'mortgage_spread');
  add('dcf', 'period', { en: 'Holding period', nl: 'Houdperiode' }, 'yrs', 0,
    per(t => settingCell(t, 'period', inputs[t].period)), 'period');
  add('dcf', 'op_cost',
    { en: 'Operating costs, share of year-1 rent',
      nl: 'Exploitatiekosten, deel van de huur in jaar 1' }, '%', 0,
    per(t => cell(pct(inputs[t].op_cost))), 'op_cost');
  add('dcf', 'price_share',
    { en: 'Purchase price, share of the average price',
      nl: 'Aankoopprijs, deel van de gemiddelde prijs' }, '%', 0,
    per(() => cell(pct(PRICE_SHARE))));
  add('dcf', 'rent_spread',
    { en: 'Rent growth above inflation', nl: 'Huurgroei boven inflatie' }, '%', 1,
    per(() => cell(pct(SHARED_DEFAULTS.rentSpread))));
  add('dcf', 'longterm_inflation',
    { en: 'Inflation after the last CPB year', nl: 'Inflatie na het laatste CPB-jaar' }, '%', 1,
    per(() => cell(pct(SHARED_DEFAULTS.longtermInflation))));

  // 3. Taxes in force in the year
  const transfer = byId.transfer_tax ? (byId.transfer_tax.values[key] ?? null)
    : (D.transferTaxValues()[shown] ?? null);
  add('tax', 'purchase_tax',
    { en: 'Transfer tax (at purchase)', nl: 'Overdrachtsbelasting (bij aankoop)' }, '%', 1,
    per(() => cell(transfer, null, null, taxPublisher('transfer_tax'))), 'purchase_tax');
  add('tax', 'corporate_tax',
    { en: 'Corporate tax, on net rent after interest',
      nl: 'Vennootschapsbelasting, over netto huur na rente' }, '%', 1,
    per(t => cell(pct(D.rateForYear((inputs[t].regime || {}).corporate_tax || {}, shown)),
      null, null, taxPublisher('corporate_tax'))), 'corporate_tax');

  const box3 = (type, part) => {
    const components = (inputs[type].regime || {}).box3_components;
    if (!components) return cell(null);
    if (part === 'effective') {
      return cell(pct(D.box3EffectiveRate(components, shown, inputs[type].ltv)),
        null, null, taxPublisher('box3'));
    }
    const known = Object.keys(components).map(Number).sort((a, b) => a - b);
    const bounded = Math.min(Math.max(shown, known[0]), known[known.length - 1]);
    return cell(pct(components[String(bounded)][part]), null, null, taxPublisher('box3'));
  };
  add('tax', 'box3',
    { en: 'Box 3, effective, on the property value', nl: 'Box 3, effectief, over de woningwaarde' },
    '%', 2, per(t => box3(t, 'effective')), 'box3');
  add('tax', 'box3_rate', { en: 'Box 3 tax rate', nl: 'Box 3-tarief' }, '%', 0,
    per(t => box3(t, 'tax_rate')));
  add('tax', 'box3_roi',
    { en: 'Box 3 implied return', nl: 'Box 3 forfaitair rendement' }, '%', 2,
    per(t => box3(t, 'implied_roi')));
  add('tax', 'box3_interest',
    { en: 'Box 3 implied interest', nl: 'Box 3 forfaitaire rente' }, '%', 2,
    per(t => box3(t, 'implied_interest')));

  // The model settings away from their default, each listed as an input:
  // the switches as on or off, and with CPB-based growth off the growth
  // figures the calculation then takes for the year.
  const now = live && live.inputs ? live.inputs() : null;
  const settings = sharedInputs(now);
  addSwitchRows(add, now, shown, settings);
  // each beside the input it concerns
  const after = { rf_follows: 'rf', rf_series: 'rf', use_cpb_exit: 'longterm_inflation',
    rent_growth_used: 'use_cpb_exit', value_growth_used: 'rent_growth_used' };
  for (const id of ['rf_series', 'rf_follows', 'use_cpb_exit', 'rent_growth_used', 'value_growth_used']) {
    const k = rows.findIndex(r => r.id === id);
    if (k < 0) continue;
    const [row] = rows.splice(k, 1);
    const at = rows.findIndex(r => r.id === after[id]);
    rows.splice(at < 0 ? rows.length : at + 1, 0, row);
  }

  // The inputs as the reader has them: the ones the results below are worked
  // out with. A value away from its default is marked edited.
  applyLive(rows, shown);
  if (now && rfSeries() !== D.DEFAULT_RF_SERIES) {
    const rf = rows.find(r => r.id === 'rf');
    if (rf) { TYPES.forEach(type => { rf.cells[type].edited = true; }); rf.edited = true; }
  }

  // Which rows differ per type, for the effects
  const differing = {};
  for (const row of rows) {
    const values = TYPES.map(type => row.cells[type].value);
    row.differs = !values.every(v => same(v, values[0]));
    if (row.differs && row.effect_row) {
      for (const type of TYPES) {
        if (type !== BASE_TYPE && !same(row.cells[type].value, row.cells[BASE_TYPE].value)) {
          differing[type] = differing[type] || new Set();
          differing[type].add(row.effect_row);
        }
      }
    }
  }

  // Under a value that differs from the first type: what that one input does
  // to the type's return, on the settings, edits and type inputs in force.
  // Four full passes per differing setting, kept while nothing changes.
  const used = {};
  for (const type of TYPES) used[type] = typeInputs(type, now);
  const usedBase = used[BASE_TYPE];
  const stateKey = JSON.stringify([settings, TYPES.map(type => used[type])]);
  if (!cache || cache.key !== stateKey) cache = { key: stateKey, base: {}, reset: {} };
  for (const type of TYPES) {
    if (!cache.base[type]) cache.base[type] = irrByYear(used[type], settings);
  }
  for (const [type, keys] of Object.entries(differing)) {
    for (const row of keys) {
      const id = `${type}:${row}`;
      if (!cache.reset[id]) cache.reset[id] = irrByYear(reset(used[type], row, usedBase), settings);
    }
  }

  for (const row of rows) {
    if (!(row.differs && row.effect_row)) continue;
    for (const type of TYPES) {
      if (type === BASE_TYPE || same(row.cells[type].value, row.cells[BASE_TYPE].value)) continue;
      const irrNow = cache.base[type][shown];
      const back = (cache.reset[`${type}:${row.effect_row}`] || {})[shown];
      if (irrNow !== undefined && back !== undefined) {
        row.cells[type].effect = round10(irrNow - back);
      }
    }
  }

  // 4. Result: what the chart draws for the year, as it has it: rounded here as
  // well as where it is shown, a figure can end a hundredth off the chart's.
  const standing = Object.fromEntries(TYPES.map(type =>
    [type, (live && live.returns ? live.returns(type) : null) || cache.base[type]]));
  add('result', 'irr', { en: 'IRR', nl: 'IRR' }, '%', 2, per(t => cell(standing[t][shown])));
  const published = D.marketData(rfSeries())[shown];
  const drawn = live && live.norm ? (live.norm() || {})[shown] : undefined;
  const norm = Number.isFinite(drawn) ? drawn : (published ? published.required_return : null);
  add('result', 'norm', { en: 'CAPM norm', nl: 'CAPM-norm' }, '%', 2, per(() => cell(norm)));
  for (const row of rows.slice(-2)) {
    const values = TYPES.map(type => row.cells[type].value);
    row.differs = !values.every(v => same(v, values[0]));
    row.edited = false;
  }
  const changed = Boolean(live && live.inputs && (live.inputs() || {}).changed);

  return { year: shown, years,
    types: TYPES.map(type => ({ id: type, label: D.TYPE_LABELS[type] })),
    base: BASE_TYPE, groups: GROUPS, rows, changed };
}

// The value each input row has with the reader's edits and settings, in the
// row's own unit, or undefined where the row is not one the reader can change.
function liveValue(id, type, now, year, published) {
  const { edits = {}, shared = {}, types = {} } = now;
  const own = types[type] || {};
  const held = param => ((edits[param] || {}).modified || {})[String(year)];
  const pct = v => (v === null || v === undefined ? undefined : round10(Number(v) * 100));
  switch (id) {
    case 'property_price': return held('property_price');
    case 'monthly_rent': return held('monthly_rent');
    case 'mortgage_rate': return held('mortgage_rate');
    case 'cpb_inflation': return pct(held('cpb_inflation'));
    case 'purchase_tax': return held('transfer_tax');
    case 'rf': {
      if (!isNum(published)) return undefined;
      // The series chosen, moved by the reader's change to the mortgage rate
      // while the risk-free rate follows it
      const series = D.RF_SERIES.includes(shared.rfSeries) ? shared.rfSeries : D.DEFAULT_RF_SERIES;
      const base = series === D.DEFAULT_RF_SERIES ? Number(published)
        : (D.riskFreeRates(series)[year] ?? Number(published));
      const shift = shared.rfFollowsMortgage ? (D.mortgageRateShift(edits)[year] || 0) : 0;
      const value = round10(base + shift);
      return same(value, published) ? undefined : value;
    }
    case 'beta': return shared.beta;
    case 'liq': return shared.liqPremium;
    case 'ltv': return pct(own.ltv);
    case 'mortgage_spread': return pct(own.mortgage_spread);
    case 'period': return own.period;
    case 'op_cost': return pct(shared.opCost);
    case 'rent_spread': return pct(shared.rentSpread);
    case 'longterm_inflation': return pct(shared.longtermInflation);
    case 'box3': {
      const components = (D.taxRegime(type) || {}).box3_components;
      if (!components || !isNum(own.ltv)) return undefined;
      return pct(D.box3EffectiveRate(components, year, own.ltv));
    }
    default: return undefined;
  }
}

function applyLive(rows, year) {
  const now = live && live.inputs ? live.inputs() : null;
  for (const row of rows) {
    row.edited = TYPES.some(type => row.cells[type].edited);
    if (!now) continue;
    for (const type of TYPES) {
      const c = row.cells[type];
      const value = liveValue(row.id, type, now, year, c.value);
      if (value === undefined || value === null || !isNum(value)) continue;
      if (same(value, c.value)) continue;
      c.value = Number(value);
      c.edited = true;
      row.edited = true;
    }
  }
}

const ON_OFF = { true: { en: 'On', nl: 'Aan' }, false: { en: 'Off', nl: 'Uit' } };

// A switch as a row: the same text in every type's cell, marked edited.
function switchCells(on) {
  return Object.fromEntries(TYPES.map(type => [type,
    { value: null, text: ON_OFF[Boolean(on)], status: null, source: null, edited: true }]));
}

function percentCells(value) {
  return Object.fromEntries(TYPES.map(type => [type,
    { value: isNum(value) ? round10(Number(value)) : null, status: null, source: null,
      edited: isNum(value) }]));
}

// The Model group's switches and the risk-free series, where the reader has
// turned one away from its default; nothing at the defaults.
function addSwitchRows(add, now, year, settings) {
  if (!now) return;
  const shared = now.shared || {};
  if (shared.useCpbExit === false) {
    add('dcf', 'use_cpb_exit', { en: 'Use CPB-based growth', nl: 'Gebruik CPB-gebaseerde groei' },
      '', 0, switchCells(false));
    // What the engine takes instead (engine.js references): the CBS rent
    // increase of the purchase year, and the mean of the CBS price change of
    // existing homes over 1 and over 10 years.
    const row = D.engineInputs(null, settings.edits).rows[year] || {};
    const valueGrowth = isNum(row.price_growth) && isNum(row.price_growth_10y)
      ? (Number(row.price_growth) + Number(row.price_growth_10y)) / 2 : null;
    add('dcf', 'rent_growth_used',
      { en: 'Rent growth used (CBS rent increase)', nl: 'Gebruikte huurgroei (huurverhoging CBS)' },
      '%', 2, percentCells(row.rent_growth));
    add('dcf', 'value_growth_used',
      { en: 'Value growth used (CBS price change, mean of 1 and 10 years)',
        nl: 'Gebruikte waardegroei (prijsontwikkeling CBS, gemiddelde van 1 en 10 jaar)' },
      '%', 2, percentCells(valueGrowth));
  }
  if (shared.rfFollowsMortgage === false) {
    add('market', 'rf_follows',
      { en: 'Risk-free rate follows the mortgage rate', nl: 'Risicovrije rente volgt de hypotheekrente' },
      '', 0, switchCells(false));
  }
  if (D.RF_SERIES.includes(shared.rfSeries) && shared.rfSeries !== D.DEFAULT_RF_SERIES) {
    add('market', 'rf_series',
      { en: 'Use government bond yield', nl: 'Rente op staatsobligaties gebruiken' },
      '', 0, switchCells(true));
  }
}

/**
 * The comparison as spreadsheet rows: values per type, then each type's effect
 * against the first type (percentage points), then where each value comes from.
 */
export function comparisonRows(year, lang) {
  const data = investorTypesPayload(year);
  const nl = lang === 'nl';
  const names = data.types.map(t => t.label[lang]);
  const effectNames = names.slice(1)
    .map(n => `${n}: ${nl ? 'effect t.o.v.' : 'effect vs'} ${names[0]} (${nl ? '%-punt' : 'pp'})`);
  const editedHead = nl ? 'Aangepast (* = niet de standaardwaarde)' : 'Edited (* = not the default value)';
  const head = [nl ? 'Groep' : 'Group', nl ? 'Invoer' : 'Input', nl ? 'Eenheid' : 'Unit']
    .concat(names, effectNames, [nl ? 'Bron' : 'Source', editedHead]);
  const groups = Object.fromEntries(data.groups.map(g => [g.id, g.label[lang]]));
  const out = [head];
  for (const row of data.rows) {
    const cells = data.types.map(t => row.cells[t.id]);
    const texts = cells.map(c => (c.source ? c.source[lang] : ''));
    const sources = new Set(texts).size === 1
      ? (texts[0] ? [texts[0]] : [])
      : names.map((n, i) => (texts[i] ? `${n}: ${texts[i]}` : '')).filter(Boolean);
    // An edited value: an asterisk in this column, with the types it holds for
    const editedTypes = data.types.filter(t => row.cells[t.id].edited);
    const mark = !editedTypes.length ? ''
      : `* ${editedTypes.length === data.types.length ? (nl ? 'alle typen' : 'all types')
        : editedTypes.map(t => t.label[lang]).join(', ')}`;
    const result = row.group === 'result' && data.changed
      ? (nl ? 'met de aangepaste waarden' : 'with the edited values') : '';
    const unit = row.unit === 'yrs' ? (nl ? 'jaar' : 'yrs') : row.unit;
    out.push([groups[row.group], row.label[lang] || row.label.en, unit]
      .concat(cells.map(c => (c.text ? c.text[lang] || c.text.en : c.value)),
        cells.slice(1).map(c => c.effect ?? null),
        [sources.join(' | '), mark || result]));
  }
  if (data.changed) {
    out.push([]);
    out.push([nl ? '* Aangepast: de waarde waarmee de uitkomst is berekend, niet de standaardwaarde.'
      : '* Edited: the value the result was worked out with, not the default value.']);
  }
  return [`${nl ? 'Beleggerstypen' : 'Investor types'} ${data.year}`, out];
}

/** Every value in the tables, as spreadsheet rows. */
export function valueRows(lang) {
  const reg = registryPayload();
  const nl = lang === 'nl';
  const groups = Object.fromEntries(reg.groups.map(g => [g.id, g.label[lang] || g.label.en]));
  const anyEdited = reg.series.some(spec => Object.keys(spec.edited || {}).length);
  const head = (nl ? ['Groep', 'Reeks', 'Eenheid', 'Gebruikt voor', 'Bron']
    : ['Group', 'Series', 'Unit', 'Used for', 'Source'])
    .concat(reg.years.map(String),
      anyEdited ? [nl ? 'Aangepast (* = niet de standaardwaarde)' : 'Edited (* = not the default value)'] : []);
  const out = [head];
  for (const spec of reg.series) {
    // A value in use that is not the published one: tinted (xlsx.js) and its
    // years in the last column, as on the sheet of the investor types
    const edited = reg.years.filter(year => (spec.edited || {})[String(year)]);
    out.push([groups[spec.group], spec.label[lang] || spec.label.en, spec.unit,
      spec.used[lang] || spec.used.en, (spec.source || {}).name || '']
      .concat(reg.years.map(year => {
        const value = spec.values[String(year)];
        return (spec.edited || {})[String(year)] ? { value, edited: true } : value;
      }), anyEdited ? [edited.length ? `* ${edited.join(', ')}` : ''] : []));
  }
  if (anyEdited) {
    out.push([]);
    out.push([nl ? '* Aangepast: de waarde waarmee de uitkomst is berekend, niet de standaardwaarde.'
      : '* Edited: the value the result was worked out with, not the default value.']);
  }
  // Which of the two risk-free rows the norm is drawn with
  const inUse = reg.series.find(spec => spec.active);
  if (inUse) {
    out.push([]);
    out.push([`${nl ? 'Risicovrije rente in gebruik' : 'Risk-free rate in use'}: ${
      inUse.label[lang] || inUse.label.en}`]);
  }
  return out;
}
