// Shared set-up for the tests: the browser globals the modules touch when they
// load, the data read from data/ on disk, and the settings each type opens with.
import { readFile } from 'node:fs/promises';

// i18n.js reads the stored language when it loads; chart.js listens for a
// language change; nothing else of the page is needed.
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.document ??= {
  addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  activeElement: null,
  createElement: tag => new FakeElement(tag),
};
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };

// A stand-in for an element, enough for the curve editor to be built and used
// in Node: children, classes, listeners, a box whose width and left can be set
// (a child has its parent's unless given its own), and the keyboard focus as
// a browser moves it: focus() on the element that has it already sends no
// focus event, nothing blurs unless focus() or blur() is called, and a field
// whose text changed while it had the keyboard sends change before blur. That is
// what a tap on a touch screen whose touchend is cancelled does to a field.
export class FakeElement {
  constructor(tag = 'div') {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentElement = null;
    this.listeners = {};
    this.attributes = {};
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.scrollWidth = 0;
    this.isConnected = true;
    this.box = {};
    const props = {};
    this.style = { setProperty: (k, v) => { props[k] = v; }, getPropertyValue: k => props[k] ?? '' };
    const classes = new Set();
    this.classList = {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      contains: c => classes.has(c),
      toggle: (c, on = !classes.has(c)) => { if (on) classes.add(c); else classes.delete(c); return on; },
    };
  }
  set innerHTML(_) { this.children = []; }
  get innerHTML() { return ''; }
  get className() { return this._className || ''; }
  set className(v) { this._className = v; String(v).split(/\s+/).filter(Boolean).forEach(c => this.classList.add(c)); }
  appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter(f => f !== fn); }
  dispatch(type, extra = {}) {
    const event = { type, target: this, cancelable: true, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }, ...extra };
    (this.listeners[type] || []).slice().forEach(fn => fn(event));
    return event;
  }
  get clientWidth() { return this.box.width ?? (this.parentElement ? this.parentElement.clientWidth : 0); }
  get clientHeight() { return this.box.height ?? 100; }
  get offsetParent() { return this.clientWidth ? this.parentElement : null; }
  getBoundingClientRect() {
    const left = this.box.left ?? (this.parentElement ? this.parentElement.getBoundingClientRect().left : 0);
    const width = this.clientWidth;
    return { left, top: 0, width, height: this.clientHeight, right: left + width, bottom: this.clientHeight };
  }
  getClientRects() { return this.clientWidth ? [this.getBoundingClientRect()] : []; }
  focus() {
    const was = document.activeElement;
    if (was === this) return;
    document.activeElement = this;
    if (was && was.leave) was.leave();
    this.valueAtFocus = this.value;
    this.dispatch('focus');
  }
  blur() {
    if (document.activeElement !== this) return;
    document.activeElement = null;
    this.leave();
  }
  leave() {
    if (this.value !== this.valueAtFocus) this.dispatch('change');
    this.dispatch('blur');
  }
  select() {}
}

// A stand-in for ECharts that keeps every option the chart hands it. Its width
// is its element's, where it has one with a width (the curve editor's), and
// its grid maps x one to one, y as 100 minus the value, so a point drawn at a
// year's x is found there again. Each chart's zrender keeps its handlers, and
// fire() sends one an event as a tap or a click would.
export const drawn = [];
globalThis.echarts ??= {
  env: { browser: {} },
  getInstanceByDom: () => null,
  init: el => {
    const handlers = {};
    const zr = {
      on(type, fn) { (handlers[type] ||= []).push(fn); },
      off() {},
      setCursorStyle() {},
      fire(type, event) { (handlers[type] || []).forEach(fn => fn(event)); },
    };
    return {
      setOption: option => drawn.push(option),
      on() {}, off() {}, resize() {}, dispose() {}, clear() {},
      getDom: () => el,
      getZr: () => zr,
      getWidth: () => (el && el.clientWidth) || 1000, getHeight: () => 500,
      convertToPixel: (_, value) => (Array.isArray(value) ? [value[0], 100 - value[1]] : value),
      convertFromPixel: () => [0, 0], containPixel: () => false,
    };
  },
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
