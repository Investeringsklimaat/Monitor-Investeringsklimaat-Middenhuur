// page-state.js - What the reader has chosen to look at, held once.
//
// None of it changes a figure: the model inputs (inputs.js) do that. These are
// the choices of what is shown:
//   type       the investor type in force: 'average' or one of the three
//   view       the chart's view: 'line' or 'boxplot'
//   parameter  the per-year series the editor shows
//   group      the open group under the chart: 'market', 'investor', 'model'
//   pageTab    the page tab: 'main-analysis' or 'data-sources'
//   dataYear   the year the Data tab compares the types in (null: the latest)
//
// The part that offers a choice writes it here; every part that shows
// something by it is told of the change. A value set again is no change, and
// nobody is told.

import { OPENING_TYPE } from './dataset.js';

const state = {
  type: OPENING_TYPE,
  view: 'line',
  parameter: 'mortgage_rate',
  group: 'market',
  pageTab: 'main-analysis',
  dataYear: null,
};

const listeners = new Set();

/** The choice in force for key. */
export function get(key) {
  if (!(key in state)) throw new Error(`no page choice ${key}`);
  return state[key];
}

/** Choose value for key; true when that is a change. */
export function set(key, value) {
  if (!(key in state)) throw new Error(`no page choice ${key}`);
  if (state[key] === value) return false;
  const was = state[key];
  state[key] = value;
  listeners.forEach(fn => fn({ key, value, was }));
  return true;
}

/**
 * fn({ key, value, was }) runs on every change; with a key, fn(value, was)
 * runs on a change of that key only. Returns a function that stops it.
 */
export function onChange(key, fn) {
  const listener = typeof key === 'function' ? key
    : change => { if (change.key === key) fn(change.value, change.was); };
  listeners.add(listener);
  return () => listeners.delete(listener);
}
