// main.js - Application entry point: the page's parts put together, and the
// one way a change travels.
//
// The page reads the published data once (modules/dataset.js) and from then
// on recalculates in this browser. Every model input is held once
// (modules/inputs.js); every place that changes one writes it there. Each
// change is announced once, and the scheduler below decides from its phase
// when the results are worked out again (modules/results.js, once per state of
// the inputs) and handed to every part that shows them. There is nothing
// behind the page.
//
// What the reader looks at is held once too: the page's choices (type, view,
// parameter, group, page tab, Data year: modules/page-state.js) and the year
// the page shows (the year focus, modules/year-state.js, made here). Each part
// that offers a choice writes it there, and each part that shows by it is
// told.

import { initializeChart, render as renderChart, setView, setYearListener, setYearMarks,
         timelineState, liftYear, onPlotChange, legendItemAt } from './modules/chart.js';
import { createTimelineFrame } from './modules/timeline-frame.js';
import { initYearGuide } from './modules/year-guide.js';
import * as R from './modules/results.js';
import { readouts } from './modules/sensitivity.js';
import { initializeTabNavigation } from './modules/tabs.js';
import {
  initInvestorType,
  activeType,
  initializeInvestorPresets,
  updateTypeSummary,
} from './modules/investor-type.js';
import * as inputs from './modules/inputs.js';
import * as pageState from './modules/page-state.js';
import { createYearState } from './modules/year-state.js';
import { initInputGroups, openGroup, refreshMarks,
         updateGroupSensitivities, setEditorPhone, onGroupOpen } from './modules/input-groups.js';
import { initMarketGroup, marketEditor, shownParam, showReadout } from './modules/market-group.js';
import * as D from './modules/dataset.js';
import { setLiveResults } from './modules/data-registry.js';
import i18n from './i18n.js';
import { initDemo, setLegendLookup, yearTapped } from './modules/demo.js';
import { initCards, updateCards } from './modules/cards.js';

initInvestorType();

// The year the page shows: held in the editor, under the pointer in the
// chart, pinned, or the latest.
const focus = createYearState();

// The Data tab's result rows are the chart's own: each type's return and the
// norm from the results as they stand, and the inputs they are worked out with.
setLiveResults({
  returns: type => R.lineByYear(type),
  inputs: () => ({
    edits: inputs.heldEdits(),
    shared: inputs.sharedValues(),
    types: Object.fromEntries(D.AVERAGE_OF.map(type => [type, inputs.typeValues(type)])),
    changed: inputs.anyChanged(),
  }),
  norm: () => R.normOf(),
});

document.addEventListener('DOMContentLoaded', async () => {
  i18n.updateDOM();

  // The published data, and what the page is drawn with.
  await D.load();

  initializeLanguageSwitcher();
  initDemo();
  // The legend is drawn on the chart's canvas: the chart says which item, and
  // so which term, lies under the pointer.
  setLegendLookup(legendItemAt);

  // The first chart: the type in force, the CAPM norm, the same type at its
  // defaults as the dashed reference (hidden until an edit moves the line),
  // and on the average's tab the three types' lines for the dot cloud.
  const results = R.current();
  focus.setYears(results.years);
  const chartContainer = document.getElementById('returnChart');
  if (chartContainer && results.years.length) {
    const first = chartFigures(results);
    initializeChart(chartContainer, results.years, first.irr, first.norm, first.reference, first.cloud);
  }
  // The frame the chart, the editor and the guide share: told whenever the
  // chart draws, its plot moves or it changes width
  timeline = createTimelineFrame(chartContainer);
  onPlotChange(() => timeline.drawn(timelineState()));
  timeline.drawn(timelineState());

  // The four cards above the chart, from the same results
  initCards({ activeType, results: () => R.current(), reference: type => R.reference(type), focus });
  // The chart marks the year the page shows, and the year pinned
  setYearMarks(focus.shown(), focus.pinned());
  focus.onChange(snap => setYearMarks(snap.year, snap.pinned));

  // The Market group with the curve editor, on the chart's years
  initMarketGroup({
    years: results.years,
    // A year the pointer is on, dragged or focused in the editor is the year
    // the cards show, marked in the chart too
    onYear: year => {
      if (year === null || year === undefined) focus.release();
      else focus.hold(year);
      liftYear(year);
      if (yearGuide) yearGuide.hold(year);
    },
    // On a phone the editor takes a tap on a year, and its hint says so
    onMode: setEditorPhone,
    flush: flushEdits,
  });
  joinEditorToChart();
  initializeCompareLink();

  initializeTabNavigation();

  // The Investor and Model groups beside the editor
  initInputGroups({
    activeType,
    marketChanged: () => inputs.yearChanged(),
    settingsConfig: D.data().investorSettings,
    taxRates: D.investorTaxRates(),
  });
  inputs.onChange(inputsChanged);
  initializeInputLinks();
  initializeRestore();

  initializeChartTypeToggle();
  initializeInvestorPresets();

  // Another type: the chart, the cards and the readouts are the type's own at
  // once. Another parameter in the editor: its readouts.
  pageState.onChange('type', () => publish('now'));
  pageState.onChange('parameter', () => updateReadouts());

  updateResetButtons();
  updateReadouts();
});

// ---------------------------------------------------------------------------
// The scheduler: when the results are worked out again, and the readouts.
//
// By the phase of the change:
// - one step of a drag in the editor ('move'): when the hand has rested for
//   EDITOR_REST; the end of the drag applies at once what still waits;
// - a finished edit, a reset, a type switch ('done'): at once, readouts with it;
// - anything else (the Investor and Model controls, the Data tab's switch):
//   once per frame, however many changes a slider sends in it, and the
//   readouts, which take several more runs of the engine, once the hand has
//   rested for READOUT_REST.
// Whatever shows an input itself (the editor, the controls, the marks and
// resets) follows every change at once.

const EDITOR_REST = 120;
const READOUT_REST = 150;

let moveTimer = null;
let pendingFrame = null;
let readoutTimer = null;

function inputsChanged(change) {
  updateResetButtons();
  if (change.phase === 'move') {
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => { moveTimer = null; publish('now'); }, EDITOR_REST);
    return;
  }
  if (change.phase === 'done') {
    clearTimeout(moveTimer);
    moveTimer = null;
    publish('now');
    return;
  }
  if (pendingFrame !== null) return;
  pendingFrame = requestAnimationFrame(() => {
    pendingFrame = null;
    publish('rest');
  });
}

// A drag ended with its last step written already: what waits for it is done now.
function flushEdits() {
  if (moveTimer === null) return;
  clearTimeout(moveTimer);
  moveTimer = null;
  publish('now');
}

// The results as they stand handed to everything that shows them; the
// readouts at once ('now') or once the hand rests ('rest').
function publish(readoutTiming) {
  if (pendingFrame !== null) { cancelAnimationFrame(pendingFrame); pendingFrame = null; }
  renderChart(chartFigures(R.current()));
  updateCards();
  updateTypeSummary();
  updateResetButtons();
  clearTimeout(readoutTimer);
  if (readoutTiming === 'now') updateReadouts();
  else readoutTimer = setTimeout(updateReadouts, READOUT_REST);
}

// What the chart draws for the tab in force.
function chartFigures(results) {
  const type = activeType();
  return {
    irr: results.lines[type].values,
    norm: results.norm,
    reference: R.reference(type).irr,
    cloud: type === D.AVERAGE_TYPE ? results.lines[D.AVERAGE_TYPE].legs : null,
  };
}

// The readout above the editor and the ones beside the inputs, for the tab in
// force and the parameter the editor shows.
function updateReadouts() {
  clearTimeout(readoutTimer);
  const readout = readouts(R.current(), activeType(), shownParam());
  showReadout(readout.editor);
  updateGroupSensitivities(readout);
}

// ---------------------------------------------------------------------------
// The buttons and links around the inputs.

// "Restore defaults", usable only when something is away from its default.
function updateResetButtons() {
  const button = document.getElementById('reset-defaults');
  if (button) button.disabled = !inputs.anyChanged();
  refreshMarks();
}

// "Restore defaults": every model input back on its default, in one change.
function initializeRestore() {
  const button = document.getElementById('reset-defaults');
  if (button) button.addEventListener('click', () => inputs.resetAll({ source: 'reset', phase: 'done' }));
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

// The line and box view buttons above the chart.
function initializeChartTypeToggle() {
  const lineChartBtn = document.getElementById('line-chart-btn');
  const boxplotBtn = document.getElementById('boxplot-btn');

  if (!lineChartBtn || !boxplotBtn) return;

  lineChartBtn.addEventListener('click', () => pageState.set('view', 'line'));
  boxplotBtn.addEventListener('click', () => pageState.set('view', 'boxplot'));
  pageState.onChange('view', view => {
    const box = view === 'boxplot';
    const [on, off] = box ? [boxplotBtn, lineChartBtn] : [lineChartBtn, boxplotBtn];
    setView(view);
    on.classList.add('active');
    off.classList.remove('active');
    on.setAttribute('aria-pressed', 'true');
    off.setAttribute('aria-pressed', 'false');
    setChartNote(box ? 'Box note' : 'Cloud note');
    renderChart(chartFigures(R.current()));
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
  link.addEventListener('click', event => {
    event.preventDefault();
    // The types are compared in the year the cards show.
    const year = Number(focus.shown());
    if (Number.isFinite(year)) pageState.set('dataYear', year);
    pageState.set('pageTab', 'data-sources');
    window.scrollTo(0, 0);
  });
}

// The settings line is written from the inputs, in the page's language.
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

// The curve editor under the chart: its years where the timeline frame puts
// the chart's, again after every drawing or change of size of the chart, the
// year the page shows marked in both, and a guide from the point held in the
// editor up to the top of the chart's plot area. The chart tells the year
// focus where the pointer is and what was pinned.
let timeline = null;
let yearGuide = null;
function joinEditorToChart() {
  const editor = marketEditor();
  if (!editor) return;
  editor.alignTo(timeline.positions);
  timeline.onLayout(() => editor.align());
  // Market opened: on a phone the editor had no width while it was closed and
  // drew nothing, so it draws once now from what it holds
  onGroupOpen(name => { if (name === 'market') editor.refresh(); });
  let marked = focus.shown();
  editor.setCurrentYear(marked);
  focus.onChange(snap => {
    if (snap.year === marked) return;
    marked = snap.year;
    editor.setCurrentYear(marked);
  });
  yearGuide = initYearGuide({ editor, positions: timeline.positions });
  setYearListener({
    hover: year => focus.hover(year),
    leave: () => focus.leave(),
    click: year => focus.click(year),
    unpin: () => focus.unpin(),
    // A tap on the chart's year with the pointer pins it (click), needs no
    // hint, and on a phone picks that year in the editor as well: its field
    // shows, without the keyboard.
    tap: year => {
      yearTapped();
      editor.pickFromChart(year);
    },
  });
}
