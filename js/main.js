// main.js - Application entry point
//
// The page reads the published data once (modules/dataset.js), works out the
// first chart from it, and from then on recalculates in this browser: with
// every edit in the per-year editor, and with every change in the Investor and
// Model groups under it (one state, modules/inputs.js), at once. There is
// nothing behind the page.

import { CurveEditor } from './modules/curve-editor.js';
import { initializeChart, updateChart, destroyChart, getView, setView,
         setCloudBases, yearPositions, irrPointAt, liftYear, onPlotChange, legendItemAt } from './modules/chart.js';
import { initYearGuide } from './modules/year-guide.js';
import {
  calculateRequiredReturn,
  getParameterData,
  applyParameterChanges,
  irrCurve,
  averageCurve,
  editedParams,
  heldEdits,
} from './modules/api.js';
import { StateManager } from './modules/state-manager.js';
import { restoreDefaults } from './modules/reset.js';
import { initSensitivity, updateSensitivities } from './modules/sensitivity.js';
import { initializeTabNavigation } from './modules/tabs.js';
import {
  initInvestorType,
  activeType,
  initializeInvestorPresets,
  updateTypeSummary,
  typeSettings,
} from './modules/investor-type.js';
import * as inputs from './modules/inputs.js';
import { initInputGroups, openGroup, refreshMarks, showType,
         updateGroupSensitivities, setEditorPhone, onGroupOpen } from './modules/input-groups.js';
import * as D from './modules/dataset.js';
import { setLiveResults } from './modules/data-registry.js';
import i18n from './i18n.js';
import { initDemo, setLegendLookup } from './modules/demo.js';
import * as engine from './modules/engine.js';
import { initCards, holdYear, shownYear, onShownYear } from './modules/cards.js';

const stateManager = new StateManager();

// The page's elements, and the curve editor (controls.verticalSliders)
const elements = {};
const controls = {};

// The reference settings per type and the taxes in force, read from the data
// once the files are in; the Investor group is drawn from them.
let investorSettingsConfig = {};
let investorTaxRates = {};

// The sensitivity readouts are about the line in force: the active type, and
// the settings and edits it is drawn with.
initSensitivity({ elements, stateManager, investorType: activeType, settings: currentSettings });
initInvestorType({ updateIRRData, updateRequiredReturnData,
                   applyTypeView, updateSensitivity: updateAllSensitivities });

// The Data tab's result rows are the chart's own: each type's return on the
// settings and the edits in force, which is the line its tab draws, and the
// norm as it is drawn.
setLiveResults({
  returns: type => {
    const own = typeSettings(type);
    const { inputs, values } = irrCurve({ ...currentSettings(), ltv: own.ltv,
      period: own.period, mortgageSpread: own.mortgage_spread }, type);
    const byYear = {};
    inputs.years.forEach((year, i) => { if (Number.isFinite(values[i])) byYear[year] = values[i]; });
    return byYear;
  },
  // The edits and settings those results are worked out with, for the inputs
  // the Data tab lists beside them.
  inputs: () => ({
    edits: heldEdits(),
    shared: inputs.sharedValues(),
    types: Object.fromEntries(D.AVERAGE_OF.map(type => [type, inputs.typeValues(type)])),
    changed: marketChanged() || inputs.anyChanged(),
  }),
  norm: () => {
    const byYear = {};
    stateManager.yearsData.forEach((year, i) => {
      const value = stateManager.requiredReturnData[i];
      if (Number.isFinite(value) && value !== 0) byYear[year] = value;
    });
    return byYear;
  },
});

document.addEventListener('DOMContentLoaded', async () => {
  i18n.updateDOM();

  // The published data, and what the page is drawn with.
  await D.load();
  investorSettingsConfig = D.data().investorSettings;
  investorTaxRates = D.investorTaxRates();

  getUIReferences();
  initializeLanguageSwitcher();
  initDemo();
  // The legend is drawn on the chart's canvas: the chart says which item, and
  // so which term, lies under the pointer.
  setLegendLookup(legendItemAt);

  initializeControls();

  // The first chart: the type in force at its defaults, the CAPM norm the
  // published figures give, and the same type at its defaults as the dashed
  // reference the live line is read against (hidden until an edit moves it).
  const first = firstPaint();
  stateManager.yearsData = first.years;
  stateManager.irrData = first.irr;
  stateManager.requiredReturnData = first.norm;
  stateManager.benchmarkIrrData = first.benchmark;

  if (elements.chartContainer && stateManager.yearsData.length > 0) {
    initializeChart(elements.chartContainer, stateManager.yearsData, stateManager.irrData,
      stateManager.requiredReturnData, stateManager.benchmarkIrrData);
    // The three lines the average's tab draws its cloud around, since that is
    // the tab the page opens on. Nothing anywhere else: on a type's tab the
    // call leaves the cloud with the line in force.
    publishAverageCloud();
  }

  // The four cards above the chart, read from the chart's own series
  initCards({ activeType, typeValues: typeLines, defaults: defaultsFor });
  joinEditorToChart();
  initializeCompareLink();

  // The editor's first parameter
  if (elements.timeVariantParam) {
    await loadParameterData(elements.timeVariantParam.value);
  }

  initializeTabNavigation();

  // The Investor and Model groups beside the editor, and the page following
  // every change in them at once
  initInputGroups({
    activeType,
    marketChanged,
    years: () => stateManager.yearsData,
    settingsConfig: investorSettingsConfig,
    taxRates: investorTaxRates,
  });
  inputs.onChange(scheduleRecalculation);
  initializeInputLinks();

  initializeChartTypeToggle();
  initializeInvestorPresets();

  updateResetButtons();
  updateGroupSensitivities();
});

// A type's settings as the page opens on them.
function settingsFor(type) {
  const s = D.investorDcfSettings(type);
  return { ltv: s.ltv, opCost: 0.23, period: s.period, rentSpread: 0.01,
    longtermInflation: 0.022, mortgageSpread: s.mortgage_spread, useCpbExit: true };
}

/**
 * The lines the page opens on.
 *
 * The active type at its defaults, the same line again as the dashed reference
 * (hidden until an edit moves the line), and the CAPM norm from the published
 * risk-free rate, beta, equity risk premium and liquidity premium.
 */
function firstPaint() {
  const type = activeType();
  const active = irrCurve(settingsFor(type), type);
  const market = D.marketData();
  return {
    years: active.inputs.years,
    irr: active.values,
    benchmark: referenceLine(),
    norm: active.inputs.years.map(year =>
      (market[year] ? market[year].required_return : 0)),
  };
}

/**
 * A type's line and the norm as a fresh page draws them: its default settings
 * and no edits. The cards show a change against these. Worked out once per type.
 */
const defaultLines = {};
function defaultsFor(type) {
  if (defaultLines[type]) return defaultLines[type];
  const curveOf = t => engine.curve(D.engineInputs(t, {}), settingsFor(t));
  let irr;
  if (type === D.AVERAGE_TYPE) {
    const legs = D.AVERAGE_OF.map(curveOf);
    irr = legs[0].map((_, i) => (legs.every(l => Number.isFinite(l[i]))
      ? legs.reduce((sum, l) => sum + l[i], 0) / legs.length : null));
  } else {
    irr = curveOf(type);
  }
  const market = D.marketData();
  const years = D.engineInputs(type === D.AVERAGE_TYPE ? D.AVERAGE_OF[0] : type, {}).years;
  const capm = years.map(year => (market[year] ? market[year].required_return : null));
  defaultLines[type] = { irr, capm };
  return defaultLines[type];
}

// The dashed reference: the active tab's own line at its defaults, the mean of
// the three types at theirs on the average's tab. The cards' small grey change
// is read against the same line.
function referenceLine() {
  return defaultsFor(activeType()).irr;
}

// Each type's own line on the settings and edits in force: the lines the Data
// tab shows and the average's tab draws its dots around.
function typeLines() {
  const out = {};
  D.AVERAGE_OF.forEach(type => {
    const own = typeSettings(type);
    out[type] = irrCurve({ ...currentSettings(), ltv: own.ltv,
      period: own.period, mortgageSpread: own.mortgage_spread }, type).values;
  });
  return out;
}

/**
 * The three lines the average's tab draws its dot cloud around.
 *
 * Only that tab has any use for them, so they are worked out only while it is
 * the tab in force; anywhere else the cloud belongs to the line in force and
 * nothing about the average is computed at all.
 */
function publishAverageCloud() {
  if (activeType() !== D.AVERAGE_TYPE) {
    setCloudBases(null, false);
    return;
  }
  const { legs } = averageCurve(currentSettings());
  setCloudBases(legs, true);
}

/**
 * What the page shows for the type chosen.
 *
 * The average has no loan share, rate spread or holding period of its own —
 * each of the three keeps its own, and on its tab all three columns of the
 * Investor group can be moved. Everything else that tab shows it shows as the
 * type tabs do, the dot cloud included, which is drawn around each of the three lines the
 * average is made of.
 *
 * The lines themselves arrive with the next recalculation; this only says which
 * of the ones already held to draw, so a click on a tab lands at once.
 */
function applyTypeView(type) {
  setCloudBases(null, type === D.AVERAGE_TYPE);
  // The Investor group highlights the type's column
  showType();
}

// ---------------------------------------------------------------------------
// A change in the Investor or Model group: the chart, the cards, the dashed
// reference and the Data tab follow at once. A slider sends a change with
// every move; those are gathered into one recalculation per frame, and the
// sensitivities, which take several more runs of the engine, wait until the
// hand rests.

let recalcFrame = null;
let sensitivityTimer = null;

function scheduleRecalculation() {
  updateResetButtons();
  if (recalcFrame !== null) return;
  recalcFrame = requestAnimationFrame(async () => {
    recalcFrame = null;
    await updateIRRData();
    await updateRequiredReturnData();
    updateTypeSummary();
    clearTimeout(sensitivityTimer);
    sensitivityTimer = setTimeout(updateAllSensitivities, 150);
  });
}

// The readout above the editor and the ones beside the inputs.
function updateAllSensitivities() {
  updateSensitivities();
  updateGroupSensitivities();
}

// ---------------------------------------------------------------------------
// The reset buttons, each usable only when there is something for it to reset.

// Whether the per-year editor holds an edit, of any parameter.
function marketChanged() {
  const editor = controls.verticalSliders;
  const open = Boolean(editor && editor.edits && editor.edits().years.length);
  return open || editedParams().length > 0;
}

// The settings line under the type tabs opens the Investor group under the
// chart and brings it into sight.
function initializeInputLinks() {
  const summary = document.getElementById('type-summary');
  if (!summary) return;
  summary.addEventListener('click', event => {
    event.preventDefault();
    openGroup('investor', { scroll: true });
  });
}

function updateResetButtons() {
  const editor = controls.verticalSliders;
  const paramEdited = Boolean(editor && editor.edits && editor.edits().years.length);
  if (elements.resetSliderParam) elements.resetSliderParam.disabled = !paramEdited;
  if (elements.resetButton) {
    elements.resetButton.disabled = !(marketChanged() || inputs.anyChanged());
  }
  refreshMarks();
}

// The line and box view buttons above the chart.
function initializeChartTypeToggle() {
  const lineChartBtn = document.getElementById('line-chart-btn');
  const boxplotBtn = document.getElementById('boxplot-btn');

  if (!lineChartBtn || !boxplotBtn) return;

  lineChartBtn.addEventListener('click', () => {
    if (getView() !== 'line') {
      setView('line');
      lineChartBtn.classList.add('active');
      boxplotBtn.classList.remove('active');
      lineChartBtn.setAttribute('aria-pressed', 'true');
      boxplotBtn.setAttribute('aria-pressed', 'false');
      setChartNote('Cloud note');
      updateChart(stateManager.irrData, stateManager.requiredReturnData);
    }
  });

  boxplotBtn.addEventListener('click', () => {
    if (getView() !== 'boxplot') {
      setView('boxplot');
      boxplotBtn.classList.add('active');
      lineChartBtn.classList.remove('active');
      boxplotBtn.setAttribute('aria-pressed', 'true');
      lineChartBtn.setAttribute('aria-pressed', 'false');
      setChartNote('Box note');
      updateChart(stateManager.irrData, stateManager.requiredReturnData);
    }
  });
}

// The note under the chart says what the view draws: the dots or the boxes. The
// key is kept on the element, so a language switch keeps the right one.
function setChartNote(key) {
  const note = document.getElementById('chart-note');
  if (!note) return;
  note.setAttribute('data-i18n', key);
  note.textContent = i18n.t(key);
}

// "Compare investor types" opens the Data tab, on the year the cards show.
function initializeCompareLink() {
  const link = document.getElementById('compare-types');
  if (!link) return;
  link.addEventListener('click', async event => {
    event.preventDefault();
    // The types are compared in the year the cards show.
    const { setTypesYear } = await import('./modules/data-page.js');
    setTypesYear(shownYear());
    const tab = document.querySelector('.tab-button[data-tab="data-sources"]');
    if (tab) tab.click();
    window.scrollTo(0, 0);
  });
}

// The settings line is written from the state, in the page's language.
document.addEventListener('languageChanged', () => {
  updateTypeSummary();
});

function initializeLanguageSwitcher() {
  const langButtons = document.querySelectorAll('.lang-btn');

  langButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      i18n.setLanguage(lang);
      langButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });

    if (btn.dataset.lang === i18n.getCurrentLanguage()) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function getUIReferences() {
  elements.timeVariantParam = document.getElementById('time-variant-param');
  elements.tvpSensitivityValue = document.getElementById('tvp-sensitivity-value');
  elements.verticalSlidersContainer = document.getElementById('vertical-sliders-container');
  elements.resetSliderParam = document.getElementById('reset-slider-param');
  elements.resetButton = document.getElementById('reset-defaults');
  elements.chartContainer = document.getElementById('returnChart');
}

// The curve editor under the chart: its years at the chart's own year
// positions, read again after every drawing or change of size of the chart,
// the year the page shows marked in both, and a guide from the point held in
// the editor up to the top of the chart's plot area.
let yearGuide = null;
function joinEditorToChart() {
  const editor = controls.verticalSliders;
  if (!editor) return;
  editor.alignTo(yearPositions);
  onPlotChange(() => editor.align());
  // Market opened: on a phone the editor had no width while it was closed and
  // drew nothing, so it draws once now from what it holds
  onGroupOpen(name => { if (name === 'market') editor.refresh(); });
  onShownYear(year => editor.setCurrentYear(year));
  editor.setCurrentYear(shownYear());
  yearGuide = initYearGuide({ editor, irrPointAt, yearPositions });
  // On a phone a tap on the chart's year pins it and picks that year in the
  // editor as well: its field shows, without the keyboard.
  document.addEventListener('hvYearClick', event => editor.pickFromChart(event.detail.year));
}

function initializeControls() {
  // The select behind the parameter tabs starts on the tab marked as open, or
  // the editor would hold one parameter under another's tab.
  const openTab = document.querySelector('.tv-tab[aria-selected="true"]');
  if (openTab && elements.timeVariantParam) {
    elements.timeVariantParam.value = openTab.dataset.param;
  }

  // Per-year values of the selected parameter, edited on a line chart.
  controls.verticalSliders = new CurveEditor(
    elements.verticalSlidersContainer,
    editorChanged,
    // The published values. A reset replaces them in one step and never
    // clears them (modules/reset.js), so there always are some.
    () => stateManager.originalParamData.values,
    // A year the pointer is on, dragged or focused in the editor is the year
    // the cards show, marked in the chart too
    year => {
      holdYear(year);
      liftYear(year);
      if (yearGuide) yearGuide.hold(year);
    },
    // On a phone the editor takes a tap on a year, and its hint says so
    setEditorPhone,
  );

  // Parameter tabs drive the (hidden) select the rest of the page reads. As
  // with the three group tabs, only the open tab is in the Tab order and Left
  // and Right open the one beside it.
  const paramTabs = [...document.querySelectorAll('.tv-tab')];
  const markParamTab = open => paramTabs.forEach(t => {
    t.setAttribute('aria-selected', String(t === open));
    t.tabIndex = t === open ? 0 : -1;
  });
  markParamTab(openTab || paramTabs[0]);
  paramTabs.forEach((tab, k) => {
    tab.addEventListener('click', () => {
      if (!elements.timeVariantParam || elements.timeVariantParam.value === tab.dataset.param) return;
      markParamTab(tab);
      elements.timeVariantParam.value = tab.dataset.param;
      elements.timeVariantParam.dispatchEvent(new Event('change'));
    });
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = paramTabs[(k + step + paramTabs.length) % paramTabs.length];
      next.click();
      next.focus();
    });
  });

  if (elements.timeVariantParam) {
    elements.timeVariantParam.addEventListener('change', handleParameterChange);
    showPriceNote();
  }

  if (elements.resetButton) {
    elements.resetButton.addEventListener('click', handleResetToDefaults);
  }

  const resetButton = document.getElementById('reset-slider-param');
  if (resetButton) {
    resetButton.addEventListener('click', handleResetParameter);
  }
}

// A parameter into the editor: from the cache where it has been shown before,
// read from the data where not.
async function loadParameterData(paramType) {
  try {
    stateManager.saveCurrentParameterState();
    stateManager.setCurrentParameter(paramType);

    if (stateManager.hasParameterState(paramType)) {
      const paramState = stateManager.restoreParameterState(paramType);

      controls.verticalSliders.setData(
        paramState.years, paramState.values, paramType, paramState.unit);

      // The readout is this parameter's own, so it is worked out with it.
      updateAllSensitivities();
      updateResetButtons();
      return;
    }

    const data = await getParameterData(paramType);

    if (data.error) {
      console.error('Error:', data.error);
      return;
    }

    const processedData = stateManager.processParameterData(data);
    controls.verticalSliders.setData(
      processedData.years, processedData.values, paramType, processedData.unit);

    updateAllSensitivities();
  } catch (error) {
    console.error('Error loading parameter data:', error);
  } finally {
    updateResetButtons();
  }
}

// The settings the engine takes for the tab in force: the shared ones and the
// type's own (modules/inputs.js).
function currentSettings() {
  return inputs.engineSettings(activeType());
}

// The line of the tab in force on the settings and edits in force.
async function updateIRRData() {
  try {
    const settings = currentSettings();
    const { inputs, values } = irrCurve(settings, activeType());

    const data = {
      irr_values: values,
      years: inputs.years,
    };
    stateManager.updateIRRData(data);
    updateChart(stateManager.irrData, stateManager.requiredReturnData, referenceLine());
    publishAverageCloud();

    // Other years than the editor holds: the editor reads its parameter again
    if (data.years
      && (stateManager.yearsData.length !== data.years.length
        || !stateManager.yearsData.every((val, idx) => val === data.years[idx]))) {
      stateManager.yearsData = data.years;
      loadParameterData(elements.timeVariantParam.value);
    }
  } catch (error) {
    console.error('Error updating IRR data:', error);
  } finally {
    updateResetButtons();
  }
}

// The CAPM norm on the settings and edits in force.
async function updateRequiredReturnData() {
  try {
    const data = await calculateRequiredReturn(inputs.get('beta'), inputs.get('liqPremium'),
      inputs.get('rfFollowsMortgage'), inputs.get('rfSeries'));
    const drawn = stateManager.requiredReturnData;
    stateManager.requiredReturnData = data.required_return_values;

    // Drawn only where this norm is not the one in the chart already.
    if (data.required_return_values.some((value, i) => value !== drawn[i])) {
      updateChart(stateManager.irrData, data.required_return_values, referenceLine());
    }
  } catch (error) {
    console.error('Error updating required return data:', error);
  } finally {
    updateResetButtons();
  }
}

// Edits are applied one at a time, so the last one the reader made is the one
// the chart ends on.
let editInFlight = null;
let editAgain = false;

// An edit from the editor. A drag sends one with every move, so those wait for
// the hand to rest. A finished edit (a typed value, the end of a drag, a point
// put back) is applied at once: a press on another tab straight after it then
// finds the edit in force, where a wait would let the Data tab read the lines
// from before it, or a switch of parameter leave it behind. The end of a drag
// whose last move has been applied already leaves nothing to apply.
let editTimer = null;

function editorChanged(values, finished = false) {
  updateResetButtons();
  const waiting = editTimer !== null;
  clearTimeout(editTimer);
  editTimer = null;
  if (finished === 'drag' && !waiting) return;
  if (finished) {
    applyParameterChangesRealtime();
    return;
  }
  editTimer = setTimeout(() => {
    editTimer = null;
    applyParameterChangesRealtime();
  }, 120);
}

async function applyParameterChangesRealtime() {
  if (editInFlight) { editAgain = true; return editInFlight; }
  editInFlight = applyParameterChangesNow().finally(() => { editInFlight = null; });
  const done = editInFlight;
  await done;
  if (editAgain) { editAgain = false; return applyParameterChangesRealtime(); }
  return done;
}

// The editor's values into the calculation, and the chart, the norm and the
// readouts after them.
async function applyParameterChangesNow() {
  try {
    const param = stateManager.currentParam;
    const values = controls.verticalSliders.getValues();
    // Only the years the reader moved are sent: the rest is the data as the
    // editor read it.
    const edited = controls.verticalSliders.edits
      ? controls.verticalSliders.edits() : { years: stateManager.currentParamData.years, values };
    const settings = currentSettings();
    stateManager.updateCurrentParameterValues(values);

    const data = await applyParameterChanges(
      param, edited.years, edited.values, settings.ltv, settings.opCost, settings.period,
      settings.rentSpread, settings.longtermInflation, settings.mortgageSpread,
      settings.useCpbExit, activeType());

    if (data.error) {
      console.error('Error:', data.error);
      return;
    }

    stateManager.updateIRRData(data);
    updateChart(stateManager.irrData, stateManager.requiredReturnData, referenceLine());
    publishAverageCloud();

    // The norm answers a change in the mortgage rate while the switch in the
    // Model group is on, so it is worked out again after an edit to that series.
    if (param === 'mortgage_rate') await updateRequiredReturnData();

    updateAllSensitivities();
  } catch (error) {
    console.error('Error applying parameter changes:', error);
  } finally {
    updateResetButtons();
  }
}

// The note on the sale price: the model buys below it. Its place is kept for
// every parameter (css/curve-editor.css), so showing it moves nothing.
function showPriceNote() {
  const note = document.getElementById('tv-price-note');
  if (!note || !elements.timeVariantParam) return;
  const on = elements.timeVariantParam.value === 'property_price';
  note.classList.toggle('tv-note-off', !on);
  note.setAttribute('aria-hidden', String(!on));
}

function handleParameterChange() {
  showPriceNote();
  stateManager.saveCurrentParameterState();
  loadParameterData(elements.timeVariantParam.value);
}

// The editor's own reset button (StateManager.resetCurrentParameter).
function handleResetParameter() {
  try {
    if (stateManager.resetCurrentParameter()) {
      controls.verticalSliders.resetValues(stateManager.originalParamData.values);
      applyParameterChangesRealtime();
    }
  } catch (error) {
    console.error('Error resetting parameter:', error);
  }
}

async function handleResetToDefaults() {
  try {
    // Every input of the Investor and Model groups back on its default, every
    // type's own settings included. Where one had changed, the change this
    // announces schedules a recalculation for the next frame as well.
    inputs.resetAll();

    // The edits are cleared and the data read again; the shared state, the
    // editor and the chart are then replaced from that reading in one go
    // (modules/reset.js), so nothing that redraws on the way finds it empty.
    await restoreDefaults({
      state: stateManager,
      param: elements.timeVariantParam ? elements.timeVariantParam.value : stateManager.currentParam,
      investorType: activeType(),
      editor: controls.verticalSliders,
      rebuildChart: data => {
        destroyChart();
        initializeChart(elements.chartContainer, data.years, data.irr_values,
          data.required_return_values, referenceLine());
      },
    });

    publishAverageCloud();

    // The settings line under the type tabs, which the reset may have changed
    updateTypeSummary();
    updateAllSensitivities();
  } catch (error) {
    console.error('Error resetting to defaults:', error);
  } finally {
    updateResetButtons();
  }
}
