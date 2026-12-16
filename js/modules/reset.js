// reset.js - "Restore defaults" for the chart's numbers and the per-year
// editor, in an order that never leaves the page's shared state half done.
//
// Everything the reset needs is read first: the chart's numbers at the
// defaults, and the published series of the parameter in force. Only then is
// the shared state replaced, in one step (StateManager.resetTo), the editor
// given the new series, and the chart rebuilt. A rebuilt chart tells the
// editor at once (onPlotChange in chart.js), and the editor reads the
// published series as it draws; read in between a clearing and a new read, as
// before, it found null there, and on a phone with the Market group closed
// the reset stopped half way with the edit still in place.

import { resetToDefaults, getParameterData } from './api.js';

/**
 * state: the StateManager; param: the parameter the editor shows;
 * investorType: the tab in force; editor: the CurveEditor (setData);
 * rebuildChart(defaults): draws the chart anew from the defaults' numbers.
 * Gives the defaults read.
 */
export async function restoreDefaults({ state, param, investorType, editor, rebuildChart }) {
  const defaults = await resetToDefaults(investorType);
  let read = param ? await getParameterData(param) : null;
  if (read && read.error) {
    console.error('Error:', read.error);
    read = null;
  }
  const series = state.resetTo(defaults, param, read);
  if (series && editor) editor.setData(series.years, series.values, series.param, series.unit);
  if (rebuildChart) rebuildChart(defaults);
  return defaults;
}
