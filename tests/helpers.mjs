// Shared set-up for the tests: the browser globals the modules touch when they
// load, the data read from data/ on disk, and the settings each type opens with.
import { readFile } from 'node:fs/promises';

// i18n.js reads the stored language when it loads; chart.js listens for a
// language change; nothing else of the page is needed.
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= {
  addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };

// A stand-in for ECharts that keeps every option the chart hands it.
export const drawn = [];
globalThis.echarts ??= {
  getInstanceByDom: () => null,
  init: () => ({
    setOption: option => drawn.push(option),
    on() {}, off() {}, resize() {}, dispose() {},
    getZr: () => ({ on() {}, off() {} }),
    getWidth: () => 1000, getHeight: () => 500,
    convertFromPixel: () => [0, 0], containPixel: () => false,
  }),
};

const root = new URL('../', import.meta.url);
export const D = await import('../js/modules/dataset.js');
D.setLoader(path => readFile(new URL(path, root), 'utf8').then(JSON.parse), 'data/');
await D.load();

export const TYPES = ['institutional', 'private', 'foreign'];

// The settings a type's tab opens with.
export function settingsFor(type) {
  const own = D.investorDcfSettings(type);
  return { ltv: own.ltv, opCost: 0.23, period: own.period, rentSpread: 0.01,
    longtermInflation: 0.022, mortgageSpread: own.mortgage_spread, useCpbExit: true };
}

export const near = (assert, a, b, tol, what) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
