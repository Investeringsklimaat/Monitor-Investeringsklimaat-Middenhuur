// Every result the Monitor's calculation gives at the defaults, worked out from
// one copy of the site: the returns per entry year for each investor type and
// for their average, the CAPM norm with the published risk-free series and with
// the government bond yield, the difference the cards show, and the
// sensitivities the readouts show for every per-year parameter and setting.
//
// The fixture tests/fixtures/engine-530393d.json was written by this file from
// commit 530393d, and tests/engine-fixture.test.mjs runs the same code on the
// tree as it is now and holds the two to each other value for value. So any
// change in a figure, however small, shows up as a failing test.
//
// Run it on a tree (an export of a commit, or the repository itself):
//
//   node tests/fixtures/make-engine-fixture.mjs <tree root> [<output file>]
//
// Without an output file the JSON goes to the standard output.
//
// It asks the same functions the page asks: results.js current() for each
// type's line, for the average (the plain mean of the three type lines, each
// at its own loan share, holding period and rate spread) and for the norm as
// main.js draws it, marketData for the norm the cards' defaults use, shownDiff
// for the difference card, and editorSensitivity and settingSensitivity on
// those results for the readouts. Nothing is recalculated here by a formula of
// its own. (Commit 530393d, which wrote the fixture, asked the same of the
// adapter api.js of its day.)
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The few browser globals the modules touch when they load (i18n.js reads the
// stored language), the same as tests/helpers.mjs sets up. Nothing is drawn.
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= {
  addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  activeElement: null,
  createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, setAttribute() {}, appendChild() {} }),
};
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };

export const YEARS = Array.from({ length: 17 }, (_, i) => 2010 + i);
export const TYPES = ['institutional', 'private', 'foreign'];
const ALL_TYPES = ['average', ...TYPES];
const SERIES = ['published', 'bond'];

// The shared settings as the page opens on them (inputs.js SHARED_DEFAULTS).
const SHARED = { opCost: 0.23, rentSpread: 0.01, longtermInflation: 0.022, useCpbExit: true };
const NORM = { beta: 0.63, liqPremium: 0.25, rfFollowsMortgage: true };

// JSON has no NaN or infinity: a value that is not a finite number is stored as
// null, as the page itself treats it (no return for that year).
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// A line by year, for exactly the years 2010-2026, in that order.
function byYear(years, values, what) {
  return YEARS.map(year => {
    const i = years.indexOf(year);
    if (i < 0) throw new Error(`${what}: year ${year} missing`);
    return num(values[i]);
  });
}

/** Work out every result from the tree at root. */
export async function computeResults(root) {
  const base = pathToFileURL(resolve(root) + '/');
  const mod = path => import(new URL(path, base).href);
  const D = await mod('js/modules/dataset.js');
  D.setLoader(path => readFile(new URL(path, base), 'utf8').then(JSON.parse), 'data/');
  await D.load();
  const inputs = await mod('js/modules/inputs.js');
  const R = await mod('js/modules/results.js');
  const { shownDiff } = await mod('js/modules/shown.js');
  const S = await mod('js/modules/sensitivity.js');
  inputs.restore('all');

  // A type's settings as its tab opens on them. The average's tab opens on the
  // average type's own figures; each of the three types then keeps its own
  // loan share, period and spread.
  const settingsFor = type => {
    const own = D.investorDcfSettings(type);
    return { ltv: own.ltv, opCost: SHARED.opCost, period: own.period,
      rentSpread: SHARED.rentSpread, longtermInflation: SHARED.longtermInflation,
      mortgageSpread: own.mortgage_spread, useCpbExit: SHARED.useCpbExit };
  };
  const settings = Object.fromEntries(ALL_TYPES.map(t => [t, settingsFor(t)]));

  // The returns, on the page as it opens: those settings, nothing edited. The
  // risk-free series is no input to them, so the line is one and the same
  // with the bond switch off and on.
  const results = R.current();
  const same = (a, b) => Object.keys({ ...a, ...b }).every(key => Object.is(a[key], b[key]));
  for (const type of ALL_TYPES) {
    if (!same(results.settings[type], settings[type])) {
      throw new Error(`${type}: the page opens on other settings than these`);
    }
  }
  if (!same({ beta: inputs.get('beta'), liqPremium: inputs.get('liqPremium'),
    rfFollowsMortgage: inputs.get('rfFollowsMortgage') }, NORM)) {
    throw new Error('the page opens on another norm than this');
  }
  const irr = {};
  for (const type of ALL_TYPES) {
    const line = results.lines[type];
    irr[type] = byYear(line.inputs.years, line.values, `IRR ${type}`);
  }

  // The norm, per series: as main.js draws it after a recalculation, and as
  // marketData gives it to the first drawing and the cards' defaults.
  const norm = {};
  const difference = {};
  for (const series of SERIES) {
    inputs.set('rfSeries', series);
    const page = R.current();
    const market = D.marketData(series);
    norm[series] = {
      page: byYear(page.years, page.norm, `norm ${series}`),
      marketData: YEARS.map(year => num(market[year]?.required_return)),
    };
    // The difference card: the IRR less the norm, of the figures as shown.
    difference[series] = Object.fromEntries(ALL_TYPES.map(type =>
      [type, YEARS.map((_, i) => num(shownDiff(irr[type][i], norm[series].page[i])))]));
  }
  inputs.restore('all');

  // The sensitivities, for every year and type. Like the returns they take no
  // risk-free series, so they are the same with the bond switch off and on.
  const editor = {};
  for (const param of Object.keys(S.EDITOR_STEPS)) {
    editor[param] = Object.fromEntries(ALL_TYPES.map(type => [type, YEARS.map(year =>
      num(S.editorSensitivity(param, year, type, results)))]));
  }
  const setting = {};
  for (const name of Object.keys(S.SETTING_STEPS)) {
    setting[name] = Object.fromEntries(ALL_TYPES.map(type => [type, YEARS.map(year =>
      num(S.settingSensitivity(name, year, type, results)))]));
  }

  return {
    settings: { types: settings, norm: NORM, years: YEARS },
    results: { irr, norm, difference, sensitivity: { editor, setting } },
  };
}

const HEADER = {
  sourceCommit: '530393d',
  generatedBy: 'tests/fixtures/make-engine-fixture.mjs',
  about: [
    'Every value is the raw double the engine gives, unrounded; null where there is no value.',
    'Each list runs over the years 2010 to 2026 in order (settings.years).',
    'irr: the return per entry year in percent, per investor type and for the average of the three as the page forms it (api.js irrCurve).',
    'norm.<series>.page: the CAPM norm as main.js draws it (api.js calculateRequiredReturn, beta 0.63, liquidity premium 0.25, following the mortgage rate, no edits); norm.<series>.marketData: the norm of dataset.js marketData, which the first drawing and the cards defaults use. series published is the bond switch off, bond is on.',
    'difference.<series>.<type>: the difference card, shown.js shownDiff of the IRR and norm.<series>.page.',
    'sensitivity.editor.<parameter>.<type>: sensitivity.js editorSensitivity per year, in percentage points; sensitivity.setting.<setting>.<type>: settingSensitivity.',
    'The returns and sensitivities take no risk-free series, so they are the same with the bond switch off and on and are stored once.',
  ],
};

// JSON with each list of numbers on one line, so the file stays short and a
// difference in one value is one changed line.
export function format(value, indent = '') {
  if (Array.isArray(value) && value.every(v => v === null || typeof v === 'number')) {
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
    console.error('usage: node make-engine-fixture.mjs <tree root> [<output file>]');
    process.exit(2);
  }
  const text = format({ header: HEADER, ...(await computeResults(root)) }) + '\n';
  if (out) await writeFile(out, text);
  else process.stdout.write(text);
}
