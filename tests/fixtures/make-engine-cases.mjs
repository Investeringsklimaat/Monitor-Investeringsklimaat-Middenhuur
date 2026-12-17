// The results of the calculation away from the defaults, worked out from one
// copy of the site: a set of edited cases (one per-year parameter edited in an
// early or a late year, one setting changed, the CPB-based growth off, the
// risk-free rate following the mortgage rate or not, the bond series), the
// Data tab and the spreadsheet for three of them, and irr() on a few cash flows
// whose answer is known.
//
// tests/fixtures/engine-cases.json was written by this file, and
// tests/engine-cases.test.mjs runs it again on the tree as it is now and holds
// the two to each other value for value.
//
//   node tests/fixtures/make-engine-cases.mjs <tree root> [<output file>]
//
// Without an output file the JSON goes to the standard output.
//
// Every case is set up the way the page sets it up: a per-year edit through
// api.js applyParameterChanges, one year at a time as the editor sends it; a
// setting through inputs.js set or setType, which round it to the step the page
// shows. The results are asked of the functions the page asks: irrCurve for
// each tab's line on inputs.engineSettings of that tab, calculateRequiredReturn
// for the norm as main.js draws it after a recalculation, shownDiff for the
// difference card, editorSensitivity and settingSensitivity for the readouts of
// the latest year. The Data tab is drawn by data-page.js itself into a
// stand-in element, and its Excel button writes the workbook through xlsx.js;
// the rows that go into it are those of data-registry.js comparisonRows and
// valueRows. Nothing is recalculated here by a formula of its own.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Stand-ins for the browser, enough for the modules to load and for the Data
// tab to be drawn: listeners kept and called (the language switch reaches the
// Data tab that way), the Data tab's element keeping what is written into it
// and the handlers put on it. Nothing is laid out, so nothing is measured.
function element() {
  return {
    style: {}, hidden: false, offsetParent: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null, appendChild: child => child,
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null, querySelectorAll: () => [],
    click() {}, remove() {}, focus() {},
  };
}
const dataTab = {
  ...element(),
  html: '',
  handlers: {},
  set innerHTML(value) { this.html = value; },
  get innerHTML() { return this.html; },
  addEventListener(type, fn) { (this.handlers[type] ||= []).push(fn); },
};
const listeners = {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = {
  addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
  removeEventListener() {},
  dispatchEvent(event) { (listeners[event.type] || []).forEach(fn => fn(event)); return true; },
  getElementById: id => (id === 'data-page' ? dataTab : null),
  querySelector: () => null, querySelectorAll: () => [],
  activeElement: null, documentElement: {}, body: element(),
  createElement: () => element(),
};
globalThis.window = { addEventListener() {}, removeEventListener() {},
  matchMedia: () => ({ matches: false }), scrollTo() {} };

export const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
const TYPES = ['institutional', 'private', 'foreign'];
const ALL_TYPES = ['average', ...TYPES];
// The tab the page opens on, and so the tab in force for the Data tab's live
// results and for the edits (its line is not stored from there).
const ACTIVE = 'average';

// The cases. edits: [parameter, year, value] in the unit the editor holds it
// (percent for a rate, a decimal for the inflation, euros); types: [type,
// setting, value] for the Investor group; shared: the Model group and the
// risk-free series. Early is 2011, late is 2026, the year the cards open on.
export const CASES = {
  mortgage_rate_early: { edits: [['mortgage_rate', 2011, 6.5]] },
  mortgage_rate_late: { edits: [['mortgage_rate', 2026, 4.5]] },
  mortgage_rate_late_rf_fixed: { edits: [['mortgage_rate', 2026, 4.5]],
    shared: { rfFollowsMortgage: false } },
  monthly_rent_early: { edits: [['monthly_rent', 2011, 950]] },
  monthly_rent_late: { edits: [['monthly_rent', 2026, 1300]] },
  cpb_inflation_early: { edits: [['cpb_inflation', 2011, 0.05]] },
  cpb_inflation_late: { edits: [['cpb_inflation', 2026, 0.015]] },
  property_price_early: { edits: [['property_price', 2011, 280000]] },
  property_price_late: { edits: [['property_price', 2026, 420000]] },
  transfer_tax_early: { edits: [['transfer_tax', 2011, 2]] },
  transfer_tax_late: { edits: [['transfer_tax', 2026, 10.4]] },
  ltv_institutional: { types: [['institutional', 'ltv', 0.55]] },
  mortgage_spread_foreign: { types: [['foreign', 'mortgage_spread', 0.025]] },
  period_private: { types: [['private', 'period', 20]] },
  op_cost: { shared: { opCost: 0.3 } },
  rent_spread: { shared: { rentSpread: 0.02 } },
  longterm_inflation: { shared: { longtermInflation: 0.03 } },
  cpb_growth_off: { shared: { useCpbExit: false } },
  beta: { shared: { beta: 0.8 } },
  liq_premium: { shared: { liqPremium: 0.5 } },
  bond_series: { shared: { rfSeries: 'bond' } },
  bond_series_mortgage_rate_late: { edits: [['mortgage_rate', 2026, 4.5]],
    shared: { rfSeries: 'bond' } },
};

// The cases whose Data tab and spreadsheet are kept as well.
export const DATA_CASES = ['mortgage_rate_late', 'cpb_growth_off', 'bond_series_mortgage_rate_late'];

// Cash flows for irr(), each with the rate a hand calculation gives.
export const CASH_FLOWS = {
  one_year: { flows: [-100, 110], hand: 0.1 },
  two_years: { flows: [-100, 0, 121], hand: 0.1 },
  // Two sign changes: roots at 10% and 20%; the rate closest to zero is taken.
  two_roots: { flows: [-100, 230, -132], hand: 0.1 },
  zero: { flows: [-100, 50, 50], hand: 0 },
  very_small: { flows: [-1000000, 1000001], hand: 0.000001 },
  very_large: { flows: [-1, 50], hand: 49 },
  near_total_loss: { flows: [-100, 1], hand: -0.99 },
  // No sign change: no rate makes the net present value zero.
  no_sign_change_positive: { flows: [100, 50], hand: NaN },
  no_sign_change_negative: { flows: [-100, -50], hand: NaN },
};

// JSON has no NaN or infinity. In the results a value that is not a finite
// number is null, as the page treats it (no figure). irr()'s own answer is
// kept as it is: a number, or the string 'NaN', 'Infinity' or '-Infinity'.
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const raw = v => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);

function byYear(years, values, what) {
  return YEARS.map(year => {
    const i = years.indexOf(year);
    if (i < 0) throw new Error(`${what}: year ${year} missing`);
    return num(values[i]);
  });
}

// The rows of one section of the Data tab as drawn: per table row the text of
// each cell, tags taken out; a cell the page marks as edited ends in
// " (edited)". The headings (h3) without the year selector.
function drawnRows(html, id) {
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) throw new Error(`Data tab: section ${id} not drawn`);
  const section = html.slice(start, html.indexOf('</section>', start));
  const text = s => s.replace(/<select[\s\S]*?<\/select>/g, '').replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ').trim();
  return {
    heading: [...section.matchAll(/<h3>([\s\S]*?)<\/h3>/g)].map(m => text(m[1])),
    rows: [...section.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(([, tr]) =>
      [...tr.matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map(([, , attrs, inner]) =>
        (/\b(dp-edited|ic-edited)\b/.test(attrs) ? `${text(inner)} (edited)` : text(inner)))),
  };
}

/** Work out every result from the tree at root. */
export async function computeCases(root) {
  const base = pathToFileURL(resolve(root) + '/');
  const mod = path => import(new URL(path, base).href);
  const D = await mod('js/modules/dataset.js');
  D.setLoader(path => readFile(new URL(path, base), 'utf8').then(JSON.parse), 'data/');
  await D.load();
  const api = await mod('js/modules/api.js');
  const inputs = await mod('js/modules/inputs.js');
  const engine = await mod('js/modules/engine.js');
  const { shownDiff } = await mod('js/modules/shown.js');
  const S = await mod('js/modules/sensitivity.js');
  const { initInvestorType, typeSettings } = await mod('js/modules/investor-type.js');
  const registry = await mod('js/modules/data-registry.js');
  const dataPage = await mod('js/modules/data-page.js');
  const i18n = (await mod('js/i18n.js')).default;

  // The average reads each type's own settings from inputs.js, as on the page.
  initInvestorType({});

  // What main.js hands the Data tab: each type's line on the settings and the
  // edits in force, the inputs they are worked out with, and the norm as
  // drawn (the norm of the last recalculation, by the position of the year).
  let drawnNorm = null;
  registry.setLiveResults({
    returns: type => {
      const own = typeSettings(type);
      const { inputs: frame, values } = api.irrCurve({ ...inputs.engineSettings(ACTIVE),
        ltv: own.ltv, period: own.period, mortgageSpread: own.mortgage_spread }, type);
      const out = {};
      frame.years.forEach((year, i) => { if (Number.isFinite(values[i])) out[year] = values[i]; });
      return out;
    },
    inputs: () => ({
      edits: api.heldEdits(),
      shared: inputs.sharedValues(),
      types: Object.fromEntries(D.AVERAGE_OF.map(type => [type, inputs.typeValues(type)])),
      changed: api.editedParams().length > 0 || inputs.anyChanged(),
    }),
    norm: () => {
      const out = {};
      drawnNorm.years.forEach((year, i) => {
        const value = drawnNorm.values[i];
        if (Number.isFinite(value) && value !== 0) out[year] = value;
      });
      return out;
    },
  });

  // A case set up as the reader sets it up, from a fresh page.
  async function setUp(name, c) {
    api.clearEdits();
    inputs.resetAll();
    for (const [type, key, value] of c.types || []) {
      if (!inputs.setType(type, key, value)) throw new Error(`${name}: ${type} ${key} not changed`);
    }
    for (const [key, value] of Object.entries(c.shared || {})) {
      if (!inputs.set(key, value)) throw new Error(`${name}: ${key} not changed`);
    }
    for (const [param, year, value] of c.edits || []) {
      const s = inputs.engineSettings(ACTIVE);
      const out = await api.applyParameterChanges(param, [year], [value], s.ltv, s.opCost,
        s.period, s.rentSpread, s.longtermInflation, s.mortgageSpread, s.useCpbExit, ACTIVE);
      if (out.error) throw new Error(`${name}: ${out.error}`);
      if ((api.heldEdits()[param] || {}).modified?.[String(year)] !== value) {
        throw new Error(`${name}: ${param} ${year} not held as an edit`);
      }
    }
  }

  const cases = {};
  const data = {};
  for (const [name, c] of Object.entries(CASES)) {
    await setUp(name, c);

    // Each tab's line, on its own settings as they stand.
    const curves = {};
    const irr = {};
    for (const type of ALL_TYPES) {
      curves[type] = api.irrCurve(inputs.engineSettings(type), type);
      irr[type] = byYear(curves[type].inputs.years, curves[type].values, `${name} IRR ${type}`);
    }
    const norm = await api.calculateRequiredReturn(inputs.get('beta'), inputs.get('liqPremium'),
      inputs.get('rfFollowsMortgage'), inputs.get('rfSeries'));
    const normByYear = byYear(norm.years, norm.required_return_values, `${name} norm`);
    const difference = Object.fromEntries(ALL_TYPES.map(type =>
      [type, YEARS.map((_, i) => num(shownDiff(irr[type][i], normByYear[i])))]));

    // The readouts are for the latest year the chart has.
    const year = Math.max(...curves[ACTIVE].inputs.years);
    const editor = {};
    for (const param of Object.keys(S.EDITOR_STEPS)) {
      editor[param] = ALL_TYPES.map(type => num(S.editorSensitivity(param, year,
        inputs.engineSettings(type), type, curves[type])));
    }
    const setting = {};
    for (const key of Object.keys(S.SETTING_STEPS)) {
      setting[key] = ALL_TYPES.map(type => num(S.settingSensitivity(key, year,
        inputs.engineSettings(type), type, curves[type])));
    }
    cases[name] = { irr, norm: normByYear, difference, sensitivity: { year, editor, setting } };

    if (!DATA_CASES.includes(name)) continue;

    // The Data tab and the workbook, as the page has them for this case.
    drawnNorm = { years: curves[ACTIVE].inputs.years, values: norm.required_return_values };
    const reg = registry.registryPayload();
    const ic = registry.investorTypesPayload(reg.years[reg.years.length - 1]);
    const entry = {
      registry: {
        rfSeries: reg.rfSeries,
        years: reg.years,
        series: Object.fromEntries(reg.series.map(s => [s.id, {
          values: reg.years.map(y => s.values[String(y)] ?? null),
          edited: reg.years.filter(y => (s.edited || {})[String(y)]),
          status: reg.years.map(y => s.status[String(y)] ?? null),
        }])),
      },
      types: {
        year: ic.year,
        changed: ic.changed,
        rows: ic.rows.map(r => ({ id: r.id, differs: r.differs, edited: Boolean(r.edited),
          cells: TYPES.map(type => {
            const cell = r.cells[type];
            const out = { value: cell.value ?? null };
            if (cell.text) out.text = cell.text.en;
            if (cell.effect !== undefined) out.effect = cell.effect;
            if (cell.edited) out.edited = true;
            return out;
          }) })),
      },
      drawn: {},
      spreadsheet: {},
    };

    // The Excel button: the workbook data-page.js builds, caught where xlsx.js
    // hands it to the browser.
    const saveWorkbook = async () => {
      let blob = null;
      const make = URL.createObjectURL;
      const revoke = URL.revokeObjectURL;
      URL.createObjectURL = b => { blob = b; return 'blob:fixture'; };
      URL.revokeObjectURL = () => {};
      try {
        const target = { closest: selector => (selector === '[data-download]' ? target : null) };
        (dataTab.handlers.click || []).forEach(fn => fn({ target, preventDefault() {} }));
      } finally {
        URL.createObjectURL = make;
        URL.revokeObjectURL = revoke;
      }
      if (!blob) throw new Error(`${name}: no workbook written`);
      const bytes = Buffer.from(await blob.arrayBuffer());
      return { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
    };

    await dataPage.showDataPage();
    for (const language of ['nl', 'en']) {
      // The language switch redraws the Data tab (its languageChanged listener).
      if (i18n.getCurrentLanguage() !== language) i18n.setLanguage(language);
      entry.drawn[language] = { types: drawnRows(dataTab.html, 'dp-types'),
        values: drawnRows(dataTab.html, 'dp-values') };
      const [sheet, comparison] = registry.comparisonRows(ic.year, language);
      entry.spreadsheet[language] = {
        sheets: ['Data', sheet],
        values: registry.valueRows(language),
        types: comparison,
        file: await saveWorkbook(),
      };
    }
    i18n.setLanguage('nl');
    data[name] = entry;
  }
  api.clearEdits();
  inputs.resetAll();

  const irr = Object.fromEntries(Object.entries(CASH_FLOWS).map(([name, c]) =>
    [name, { flows: c.flows, hand: raw(c.hand), irr: raw(engine.irr(c.flows.slice())) }]));

  return {
    settings: { years: YEARS, types: ALL_TYPES, cases: CASES, dataCases: DATA_CASES },
    results: { cases, data, irr },
  };
}

const HEADER = {
  sourceCommit: '7c82fa5',
  generatedBy: 'tests/fixtures/make-engine-cases.mjs',
  about: [
    'Every value is the raw double the page gives, unrounded; null where there is no value.',
    'settings.cases: each case from a fresh page; edits as [parameter, year, value], types as [type, setting, value], shared as the Model group and the risk-free series.',
    'cases.<case>.irr.<type>, .norm, .difference.<type>: per year 2010 to 2026 (settings.years). irr is api.js irrCurve on inputs.engineSettings of that tab; norm is api.js calculateRequiredReturn as main.js draws it; difference is shown.js shownDiff.',
    'cases.<case>.sensitivity: sensitivity.js editorSensitivity and settingSensitivity in the year given, per type in the order of settings.types.',
    'data.<case>: registry and types are data-registry.js registryPayload and investorTypesPayload; drawn is the Data tab as data-page.js writes it, per table row the text of each cell, " (edited)" where the page marks a cell edited; spreadsheet holds the rows of valueRows and comparisonRows and the size and SHA-256 of the workbook the Excel button writes.',
    'irr: engine.js irr() on each cash flow, with the rate a hand calculation gives (hand); NaN is the string "NaN".',
  ],
};

// JSON with each list of plain values on one line, so a difference in one
// value is one changed line.
export function format(value, indent = '') {
  const flat = v => v === null || typeof v !== 'object'
    || (!Array.isArray(v) && Object.values(v).every(x => x === null || typeof x !== 'object'));
  if (Array.isArray(value) && value.every(flat)) {
    return `[${value.map(v => JSON.stringify(v)).join(', ')}]`;
  }
  if (value && typeof value === 'object') {
    const inner = indent + '  ';
    const items = Array.isArray(value)
      ? value.map(v => inner + format(v, inner))
      : Object.entries(value).map(([k, v]) => `${inner}${JSON.stringify(k)}: ${format(v, inner)}`);
    const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
    return items.length ? `${open}\n${items.join(',\n')}\n${indent}${close}` : `${open}${close}`;
  }
  return JSON.stringify(value);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [root, out] = process.argv.slice(2);
  if (!root) {
    console.error('usage: node make-engine-cases.mjs <tree root> [<output file>]');
    process.exit(2);
  }
  const text = format({ header: HEADER, ...(await computeCases(root)) }) + '\n';
  if (out) await writeFile(out, text);
  else process.stdout.write(text);
}
