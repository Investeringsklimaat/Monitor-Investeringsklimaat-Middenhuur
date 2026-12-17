// curve-editor.js - Per-year values of one parameter as a line you edit on the
// chart.
//
// An input control, kept quiet next to the IRR chart: a thin grey line for the
// data as published, small handles for the values the model uses, and only the
// edited years in dark ink with the gap shaded. Press a handle and drag to move
// that year; keep the button down and move sideways to draw the course over
// several years; double-click a handle to give it back its published value.
// Under each handle its value is always an editable number: Tab moves to the
// next year, Enter applies.
//
// Where each year stands is the chart's: the editor reads the chart's year
// positions and draws its points, fields and labels there (editor-fit.js). On
// a phone, where the years stand too close to drag or to type under each, the
// points only show the course: a tap on a year gives one field for that year
// under the editor, with a reset beside it.
//
// The editor sits in the Market group. On a phone a closed group is
// display: none, so the editor then has no width: anything it measured there
// (the years' x, whether it works as on a phone) would be wrong, and anything
// it drew would be drawn into nothing. While it has no width it therefore
// neither measures nor draws, and only notes that it owes a drawing; when it
// has a width again (refresh(), called when Market is opened, and its own size
// watcher) it draws once, from the state it holds by then.

import i18n from '../i18n.js';
import { MONO } from './theme.js';
import { readNumber, watchSize, formatNumber } from './utils.js';
import { keepAboveKeyboard, reveal } from './keyboard-room.js';
import { PARAMS } from './dataset.js';
import {
  FONT_MAX, localPositions, spacingOf, isPhone, fieldFit, labelStep, keeps, editorPlot,
} from './editor-fit.js';
import { phoneLayout, coarsePointer } from './layout.js';

// ECharts goes by the browser's name, and under Edge's it listens to pointer
// events alone, of which it passes over every move of a finger or a pen: a
// point could be pressed there but not dragged. Edge is Chrome underneath, so
// it is given what Chrome gets: the mouse's events, and those of a touch screen
// where there is one.
if (echarts.env.browser.newEdge) {
  echarts.env.pointerEventsSupported = false;
  echarts.env.touchEventsSupported = 'ontouchstart' in window;
}

const INK = '#1a1a1a';
const MUTED = '#8a8a8a';
const LINE = '#7a7a7a';
// An edited year: a light tint in its point and its value cell (the cell's in
// css/curve-editor.css)
const TINT = '#dde5f0';

// A drag's rounding and display per parameter, in the units the data holds
// (CPB inflation as a decimal, the rest as shown); the range a value may take
// is the data's own (dataset.js PARAMS). scale turns a value into what the
// editor shows and takes: CPB inflation in percent, the sale price in
// thousands of euros ("490" is 490,000), so that its figure is as short as the
// others' and every year keeps its field from a tablet's width up. Only the
// editor counts in thousands: the Data tab and the sensitivity keep
// whole euros. A typed value is not rounded.
const SPECS = {
  mortgage_rate: { round: 0.01, decimals: 2, unit: '%', scale: 1 },
  monthly_rent: { round: 1, decimals: 0, unit: '€', scale: 1 },
  cpb_inflation: { round: 0.001, decimals: 1, unit: '%', scale: 100 },
  property_price: { round: 500, decimals: 0, unit: '€', scale: 0.001 },
  transfer_tax: { round: 0.1, decimals: 1, unit: '%', scale: 1 },
};
const FALLBACK = { min: -1e9, max: 1e9, round: 0.01, decimals: 2, unit: '', scale: 1 };

// A value as the editor shows it, back in the data's units. The sale price
// comes back in whole euros: a figure in thousands with decimals ("50.035")
// would otherwise carry the noise of the division into the Data tab.
function unscaled(v, s) {
  return s.scale < 1 ? Math.round(v / s.scale) : v / s.scale;
}

// px from a point that counts as pressing it; wider for a finger
const hitRadius = () => (coarsePointer() ? 26 : 16);

export class CurveEditor {
  // onValueChange(values, finished) hears of every change the reader makes
  // (see changed()). onYear, when given, hears of the year a drag, a focused
  // field or the phone's picked year holds, and of null when the drag ends or
  // the field is left. onMode hears whether the editor works as on a phone,
  // each time that changes.
  constructor(container, onValueChange, onYear = null, onMode = null) {
    this.container = container;
    this.onValueChange = onValueChange;
    this.onYear = onYear;
    this.onMode = onMode;
    this.years = [];
    this.values = [];
    // The series as published: the line an edit is measured against
    this.published = [];
    this.paramType = '';
    this.chart = null;
    this.drag = null;
    this.frozenRange = null;
    this.inputs = [];
    // The year the page shows (the cards' year), marked here as in the chart
    this.current = null;
    // The year the pointer is on, while no point is dragged
    this.hovered = null;
    // The chart's year positions (getPositions gives them in the window's x),
    // and the same in the editor's own box; none until the chart is drawn
    this.getPositions = null;
    this.xs = null;
    // Whether it works as on a phone, and the year its one field holds there
    this.phone = false;
    this.picked = -1;
    // The text the phone's field was last given by the editor itself: only
    // text that differs from it was typed by the reader and is applied.
    this.pickGiven = '';
    // Away from a phone: the index of the row field that has the keyboard
    // (-1: none)
    this.typing = -1;
    // How the value fields fit: in this font and width
    this.fit = { width: 42, font: FONT_MAX };
    // Something asked to be drawn or measured while the editor had no width;
    // the next look at it with a width draws it all again
    this.owed = false;

    document.addEventListener('languageChanged', () => this.draw(true));
  }

  spec() {
    const own = SPECS[this.paramType];
    if (!own || !PARAMS[this.paramType]) return FALLBACK;
    const [min, max] = PARAMS[this.paramType].limits;
    return { ...own, min, max };
  }

  original() {
    return this.published.length === this.values.length ? this.published : [...this.values];
  }

  // A series to show: its years, the values in force and the values as
  // published, which an edit is measured against.
  setData(years, values, paramType, published = values) {
    // Text typed in the phone's field belongs to the data it was typed for.
    // It is dropped before the values change, so that nothing on the way
    // (align() may leave phone mode and pick no year, which applies pending
    // text) can write it over the new values.
    this.dropPick();
    this.drag = null;
    this.years = [...years];
    this.values = [...values];
    this.published = [...published];
    this.paramType = paramType;
    this.frozenRange = null;
    if (this.picked >= this.years.length) this.picked = -1;
    this.ensureChart();
    this.buildInputs();
    this.align();
    this.draw(true);
    // The field starts again from the new data's value for its year
    this.updatePick(true);
  }

  // A drag still going on is thrown away: the series goes back to the values
  // it had when the point was pressed, written as a finished edit, and the
  // pointer's further moves and release change nothing. Called before the
  // editor is given another series (a second pointer that picks another
  // parameter while the first one drags). Gives whether there was a drag.
  cancelDrag() {
    if (!this.drag) return false;
    const { before, moved } = this.drag;
    this.drag = null;
    this.frozenRange = null;
    this.hovered = null;
    this.holdYear(null);
    if (moved) {
      this.values = [...before];
      this.draw();
      this.changed(true);
    }
    return true;
  }

  getValues() {
    return [...this.values];
  }

  // The years the reader actually moved, and nothing else. What the editor
  // holds for the other years is the data as it was when the editor read it,
  // and sending that back would make it an edit the reader never made.
  edits() {
    const published = this.original();
    const years = [];
    const values = [];
    this.years.forEach((year, i) => {
      const was = published[i];
      if (!Number.isFinite(this.values[i])) return;
      if (Number.isFinite(was) && Math.abs(this.values[i] - was) < 1e-9) return;
      years.push(year);
      values.push(this.values[i]);
    });
    return { years, values };
  }

  // New values for the series shown, changed somewhere else than here (a
  // reset): typed text that was not applied belongs to the values before.
  setValues(values, published = this.published) {
    this.dropPick();
    this.drag = null;
    this.values = [...values];
    this.published = [...published];
    this.frozenRange = null;
    this.draw();
    this.updatePick(true);
  }

  // The year the page shows: a larger hollow point, its value cell marked.
  setCurrentYear(year) {
    const next = year === null || year === undefined ? null : String(year);
    if (next === this.current) return;
    this.current = next;
    this.draw();
  }

  // getPositions() gives the years' positions: { xs } in the window's x, one
  // per year (the timeline frame's, timeline-frame.js). The editor has no positions
  // of its own; it takes these on every resize or redraw of either.
  alignTo(getPositions) {
    this.getPositions = getPositions;
    this.align();
  }

  align() {
    if (!this.chart) return;
    // Hidden, there is nothing to measure: the years' x, the phone mode and
    // the drawing stay as they were, and the editor is drawn again once shown
    if (this.hidden()) { this.owed = true; return; }
    const el = this.chart.getDom();
    // The editor's canvas may not have heard of its own new size yet
    if (this.chart.getWidth() !== el.clientWidth || this.chart.getHeight() !== el.clientHeight) {
      this.chart.resize();
    }
    const at = this.getPositions ? this.getPositions() : null;
    const box = el.getBoundingClientRect();
    let xs = at && at.xs.length === this.years.length ? localPositions(at.xs, box.left) : null;
    if (xs && !xs.every(x => x >= 0 && x <= box.width)) xs = null;
    const same = xs && this.xs && xs.every((x, i) => Math.abs(x - this.xs[i]) < 0.01);
    if (!this.owed && (same || (!xs && !this.xs))) return;
    this.owed = false;
    this.xs = xs;
    this.setPhone(xs ? isPhone(spacingOf(xs), phoneLayout()) : false);
    this.draw(true);
  }

  // Whether the editor has no width to measure or draw in: its group closed
  // on a phone (display: none), or not yet laid out
  hidden() {
    return !this.chart || !(this.chart.getDom().clientWidth > 0);
  }

  // The editor shown again (its group opened, or its width back from zero):
  // the chart's years read again and, if anything was asked of it while it
  // was hidden or the years moved, drawn once from what it holds now. Does
  // nothing while it is still hidden, and nothing more when nothing changed.
  refresh() {
    this.align();
  }

  setPhone(phone) {
    if (phone === this.phone) return;
    this.phone = phone;
    this.container.classList.toggle('curve-editor-phone', phone);
    if (!phone) this.pick(-1);
    if (this.onMode) this.onMode(phone);
  }

  // A year's point in the window's pixels, for the guide to the chart: at the
  // chart's own x for that year.
  pointAt(year) {
    if (!this.chart || !this.xs || this.hidden()) return null;
    const i = this.years.findIndex(y => String(y) === String(year));
    if (i < 0) return null;
    const box = this.chart.getDom().getBoundingClientRect();
    const [, y] = this.chart.convertToPixel('grid', [this.xs[i], this.display(this.values[i])]);
    return { x: box.left + this.xs[i], y: box.top + y };
  }

  // ---------- drawing ----------

  ensureChart() {
    if (this.chart) return;
    this.container.innerHTML = '';
    this.container.classList.add('curve-editor');
    const el = document.createElement('div');
    el.className = 'curve-editor-chart';
    this.container.appendChild(el);
    this.row = document.createElement('div');
    this.row.className = 'curve-editor-values';
    this.container.appendChild(this.row);
    this.buildPick();
    this.chart = echarts.init(el, null, { renderer: 'canvas' });
    // A change of size, the return from no width included (utils.js), is
    // one more look: align() resizes the canvas and redraws what moved.
    watchSize(el, () => this.refresh());
    this.bind();
  }

  display(v) {
    const s = this.spec();
    return v * s.scale;
  }

  range() {
    if (this.frozenRange) return this.frozenRange;
    const s = this.spec();
    const all = [...this.values, ...this.original()].filter(Number.isFinite).map(v => v * s.scale);
    let lo = Math.min(...all);
    let hi = Math.max(...all);
    const pad = (hi - lo) * 0.25 || Math.abs(hi) * 0.2 || 1;
    lo = Math.max(s.min * s.scale, lo - pad);
    hi = Math.min(s.max * s.scale, hi + pad);
    if (s.unit === '%' && lo > 0 && lo < pad * 2) lo = 0;
    return { lo, hi };
  }

  // Any departure from the published value, as in edits()
  edited(i) {
    const o = this.original()[i];
    return Math.abs(this.values[i] - o) > 1e-9;
  }

  option() {
    const orig = this.original().map(v => this.display(v));
    const cur = this.values.map(v => this.display(v));
    const { lo, hi } = this.range();
    const { xs } = this;

    return {
      animation: false,
      textStyle: { fontFamily: MONO },
      // The plot is the editor's whole width, its x the editor's own pixels,
      // so each year is drawn exactly at the x the chart gave it.
      ...editorPlot(this.chart.getWidth()),
      tooltip: { show: false },
      yAxis: {
        type: 'value',
        min: lo,
        max: hi,
        scale: true,
        splitNumber: 3,
        axisLine: { show: false },
        axisLabel: {
          // Inside the plot at its left edge, in the room the chart keeps for
          // its own figures left of the first year: the same column as the
          // chart's. A phone's room is smaller, its figures too, small enough
          // to leave a gap before the first year's point.
          inside: true,
          margin: 0,
          verticalAlign: 'bottom',
          color: '#9a9a9a', fontFamily: MONO,
          fontSize: this.phone ? 8 : 10,
          // A rent or a price with its thousands grouped, a rate with the
          // decimals it needs; both in the page's language.
          formatter: v => (this.spec().unit === '€'
            ? formatNumber(Math.round(v), 0, i18n.getCurrentLanguage(), { grouping: true })
            : `${formatNumber(+v.toFixed(2), 0, i18n.getCurrentLanguage(), { maxDecimals: 2 })}%`),
        },
        splitLine: { lineStyle: { color: 'rgba(0, 0, 0, 0.05)' } },
      },
      series: [
        {
          // The gap between published and used values, shaded per segment
          id: 'gap',
          type: 'custom',
          silent: true,
          z: 1,
          data: cur.slice(0, -1).map((_, i) => i),
          renderItem: (params, api) => {
            const i = api.value(0);
            const [a, b] = [xs[i], xs[i + 1]];
            return {
              type: 'polygon',
              shape: { points: [api.coord([a, orig[i]]), api.coord([b, orig[i + 1]]),
                api.coord([b, cur[i + 1]]), api.coord([a, cur[i]])] },
              style: { fill: 'rgba(26, 26, 26, 0.07)' },
            };
          },
          encode: { x: 0 },
        },
        {
          id: 'orig',
          type: 'line',
          z: 2,
          silent: true,
          data: orig.map((v, i) => [xs[i], v]),
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#c4c4c4' },
        },
        {
          id: 'edit',
          type: 'line',
          z: 5,
          // Every point hollow; an edited one tinted, the year shown larger.
          data: cur.map((v, i) => {
            const edited = this.edited(i);
            const current = String(this.years[i]) === this.current || i === this.picked;
            return {
              value: [xs[i], v],
              symbol: 'circle',
              symbolSize: current ? 12 : (edited ? 9 : 7),
              itemStyle: {
                color: edited ? TINT : '#fff',
                borderColor: current || edited ? INK : MUTED,
                borderWidth: current ? 2 : 1.5,
              },
            };
          }),
          showAllSymbol: true,
          lineStyle: { width: 1.5, color: LINE },
          // On a phone the points only show; a tap picks the year
          emphasis: { disabled: this.phone, scale: 1.3 },
          cursor: this.phone ? 'pointer' : 'ns-resize',
        },
      ],
    };
  }

  // ---------- the numbers under the handles ----------

  // A typed value for year i, by one rule for every field that takes one: the
  // text as it was shown is no edit (a published value can have more decimals
  // than its field shows); text that is no number, or the value the year
  // already has, puts the field back; anything else is kept within range.
  // refresh shows the value the curve took in the field that still has the
  // keyboard (draw() leaves a focused field's text alone).
  applyTyped(i, text, refresh) {
    const s = this.spec();
    if (text === this.shown(i, true) || text === this.shown(i)) return;
    const v = readNumber(text, i18n.getCurrentLanguage(), s.min * s.scale, s.max * s.scale);
    if (!Number.isFinite(v)) { refresh(); return; }
    // A sale price typed in whole euros out of habit ("490000") is above any
    // figure in thousands the field takes, and within the euros it takes: it
    // is read as euros rather than clamped to the top of the range.
    let next = this.clamp(unscaled(v, s));
    if (s.scale < 1 && v > s.max * s.scale && v >= s.min && v <= s.max) next = this.clamp(v);
    if (next === this.values[i]) { refresh(); return; }
    this.values[i] = next;
    this.draw();
    refresh();
    this.changed(true);
  }

  // A year given back its published value (a double-click, or the phone's reset)
  restore(i) {
    if (i < 0 || !this.edited(i)) return;
    this.values[i] = this.original()[i];
    this.draw();
    this.changed(true);
  }

  buildInputs() {
    this.row.innerHTML = '';
    this.inputs = this.years.map((year, i) => {
      const cell = document.createElement('label');
      cell.className = 'curve-editor-cell';
      const input = document.createElement('input');
      input.className = 'curve-editor-num';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.setAttribute('aria-label', `${year}`);
      const yearLabel = document.createElement('span');
      yearLabel.className = 'curve-editor-year';
      yearLabel.textContent = year;
      cell.appendChild(input);
      cell.appendChild(yearLabel);
      this.row.appendChild(cell);

      const apply = () => this.applyTyped(i, input.value, () => this.updateInputs(true));
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); apply(); input.select(); }
        if (e.key === 'Escape') { e.preventDefault(); this.updateInputs(true); input.select(); }
      });
      input.addEventListener('change', apply);
      // While it has the keyboard the field holds the plain number, without
      // thousands separators; away from it, the number as the page writes it.
      input.addEventListener('focus', () => {
        this.typing = i;
        input.value = this.shown(i, true);
        input.select();
        this.holdYear(year);
        keepAboveKeyboard(input);
      });
      input.addEventListener('blur', () => {
        if (this.typing === i) this.typing = -1;
        this.holdYear(null);
        this.updateInputs();
      });
      // On a phone the row holds only the years, and a tap on one picks it
      cell.addEventListener('click', e => {
        if (!this.phone) return;
        e.preventDefault();
        this.pick(i, { focus: true });
      });
      return input;
    });
  }

  // The phone's one field: the year picked, its value, and a reset beside it.
  // Built once; it shows only on a phone, and only once a year is picked.
  buildPick() {
    const box = document.createElement('div');
    box.className = 'curve-editor-pick';
    const label = document.createElement('label');
    const year = document.createElement('span');
    year.className = 'curve-editor-pick-year';
    const input = document.createElement('input');
    input.className = 'curve-editor-num curve-editor-pick-num';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'curve-editor-pick-reset';
    label.appendChild(year);
    label.appendChild(input);
    box.appendChild(label);
    box.appendChild(reset);
    this.container.appendChild(box);
    this.pickBox = box;
    this.pickYear = year;
    this.pickInput = input;
    this.pickReset = reset;

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.applyPick(); input.select(); }
      if (e.key === 'Escape') { e.preventDefault(); this.updatePick(true); input.select(); }
    });
    // A tap in the editor makes the field's year the page's year by pick()
    // itself; a focus here also comes from a tap on the field (after a chart
    // tap picked its year, or after it was left), and holds that year. Either
    // way the field is kept in sight above the keyboard. A tap on another
    // year keeps the keyboard in the field (its touchend is cancelled), so
    // neither a focus nor a blur nor a change is seen then: pick() applies the
    // typed text and moves the year by direct calls instead.
    input.addEventListener('focus', () => {
      keepAboveKeyboard(input);
      if (this.picked < 0) return;
      this.givePick(this.shown(this.picked, true));
      input.select();
      this.holdYear(this.years[this.picked]);
    });
    // Leaving the field for anything else applies what was typed and lets the
    // year go, so the chart's pinned year or the latest year shows again.
    input.addEventListener('blur', () => {
      this.applyPick();
      this.holdYear(null);
      this.updatePick();
    });
    // Pressed, the reset would take the keyboard from the field first, and the
    // field's own change would be applied on the way: the press keeps it.
    reset.addEventListener('mousedown', e => e.preventDefault());
    reset.addEventListener('click', () => {
      this.restore(this.picked);
      this.updatePick(true);
    });
  }

  // Picks year i for the phone's field (-1: none), the one way the picked year
  // changes. What was typed for the year picked before is applied first (text
  // that is no number is dropped, as on Enter), then the new year is picked.
  // Both are direct calls: on a touch screen a tap on another year leaves the
  // keyboard in the field, and no blur or change would come to do either.
  // focus: the field takes the keyboard at once, as after a tap on a year in
  // the editor, and the year is held as the year the page shows, so the cards
  // move with it at once. Without it no year is held.
  pick(i, { focus = false } = {}) {
    if (i >= this.years.length) i = -1;
    this.applyPick();
    const was = this.picked;
    this.picked = i;
    if (i !== was) this.draw();
    this.updatePick(true);
    if (i >= 0 && focus) this.holdYear(this.years[i]);
    else if (was >= 0) this.holdYear(null);
    if (focus && i >= 0 && this.pickInput) {
      // A field that already has the keyboard sees no focus event: it is
      // brought into sight here for the new year.
      if (document.activeElement === this.pickInput) reveal(this.pickInput);
      this.pickInput.focus();
      this.pickInput.select();
    }
  }

  // The text in the phone's field, applied to the year it was typed for.
  // Only text the reader typed: what the editor put there itself is no edit.
  applyPick() {
    if (this.picked < 0 || !this.pickInput) return;
    if (this.pickInput.value === this.pickGiven) return;
    this.applyTyped(this.picked, this.pickInput.value, () => this.updatePick(true));
  }

  // The phone's field given a text by the editor, not by the reader
  givePick(text) {
    this.pickInput.value = text;
    this.pickGiven = text;
  }

  // Typed text in the phone's field forgotten without being applied
  dropPick() {
    if (this.pickInput) this.givePick(this.pickInput.value);
  }

  // A row field's typed text applied to its year, then the field let go: its
  // year no longer held, the keyboard taken from it. Away from a phone this is
  // what a tap on a year in the chart does first. On a touch screen that tap
  // keeps the keyboard in the field (the chart cancels its touchend), so no
  // change or blur would come to apply the text or let the year go; both are
  // done here by direct calls, and the blur that follows finds nothing left.
  leaveRow() {
    const i = this.typing;
    const input = this.inputs[i];
    if (i < 0 || !input) return;
    this.applyTyped(i, input.value, () => this.updateInputs(true));
    this.typing = -1;
    this.holdYear(null);
    input.blur();
  }

  // A year tapped on the chart: picked here too where the editor is on a
  // phone and can be seen, without the keyboard: the field may be out of
  // sight, and the chart has pinned the year the page shows. A field that
  // still has the keyboard gives up its typed value and its year first, on a
  // phone as away from it.
  pickFromChart(year) {
    if (!this.phone) { this.leaveRow(); return; }
    if (this.pickInput && document.activeElement === this.pickInput) this.pickInput.blur();
    if (!this.container.getClientRects().length) return;
    this.pick(this.years.findIndex(y => String(y) === String(year)));
  }

  updatePick(force = false) {
    if (!this.pickBox) return;
    const i = this.picked;
    const on = this.phone && i >= 0;
    this.pickBox.classList.toggle('on', on);
    this.pickReset.textContent = i18n.t('Reset year');
    if (!on) return;
    const edited = this.edited(i);
    this.pickYear.textContent = this.years[i];
    this.pickInput.setAttribute('aria-label', `${this.years[i]}`);
    this.pickInput.classList.toggle('edited', edited);
    this.pickReset.classList.toggle('on', edited);
    const focused = document.activeElement === this.pickInput;
    if (!force && focused) return;
    this.givePick(this.shown(i, focused));
  }

  // A year's value as its field shows it: a published one in the parameter's
  // own decimals, the reader's with every decimal it was given. A rent or a
  // price has its thousands grouped, except while it is being typed (plain).
  shown(i, plain = false) {
    const s = this.spec();
    return formatNumber(this.values[i] * s.scale, s.decimals, i18n.getCurrentLanguage(), {
      maxDecimals: this.edited(i) ? 10 : s.decimals,
      grouping: !plain && s.unit === '€',
    });
  }

  updateInputs(force = false) {
    this.inputs.forEach((input, i) => {
      const edited = this.edited(i);
      const cell = input.parentElement;
      cell.classList.toggle('edited', edited);
      input.classList.toggle('edited', edited);
      cell.classList.toggle('current', String(this.years[i]) === this.current);
      cell.classList.toggle('picked', this.phone && i === this.picked);
      const focused = document.activeElement === input;
      if (!force && focused) return;
      input.value = this.shown(i, focused);
    });
    this.fitInputs();
    this.updatePick(force);
  }

  // The width of a text at the fields' full size, in their own type
  measure(text) {
    if (this.measureCtx === undefined) {
      try { this.measureCtx = document.createElement('canvas').getContext('2d') || null; } catch (e) { this.measureCtx = null; }
    }
    const ctx = this.measureCtx;
    if (!ctx || !this.inputs.length) return text.length * FONT_MAX * 0.6;
    const style = getComputedStyle(this.inputs[0]);
    ctx.font = `600 ${FONT_MAX}px ${style.fontFamily}`;
    return ctx.measureText(text).width;
  }

  // The fields between the chart's years (editor-fit.js decides): one font for
  // the row, smaller where the years stand close, and every year keeps its
  // field and its year. A field whose own number is longer than the rest (a
  // typed value with many decimals) is set smaller on its own, until the whole
  // of it shows. On a phone only the years show, as many as fit.
  fitInputs() {
    if (!this.xs || !this.inputs.length) return;
    // Text is measured against the years' spacing: not while hidden
    if (this.hidden()) { this.owed = true; return; }
    const band = spacingOf(this.xs);
    let fit;
    let step = 1;
    if (this.phone) {
      step = labelStep(band, this.measure(String(this.years[0])) * (9.5 / FONT_MAX));
      fit = { width: Math.max(1, Math.floor(band * step) - 1), font: FONT_MAX };
    } else {
      const widest = Math.max(...this.years.map((_, i) => this.measure(this.shown(i))));
      fit = fieldFit(band, widest);
    }
    this.fit = fit;
    this.row.style.setProperty('--cell-font', `${fit.font}px`);
    this.inputs.forEach((input, i) => {
      const cell = input.parentElement;
      cell.style.width = `${fit.width}px`;
      // Only a phone's row of years is thinned; its fields are not in the row
      cell.classList.toggle('thin-off', !keeps(i, step));
      input.style.fontSize = '';
      if (this.phone || !input.isConnected || !cell.offsetParent) return;
      let size = fit.font;
      while (size > 6 && input.scrollWidth > input.clientWidth) {
        size -= 0.25;
        input.style.fontSize = `${size}px`;
      }
    });
  }

  // Each field and year at the chart's x for its year
  placeInputs() {
    if (!this.inputs.length) return;
    this.row.hidden = !this.xs;
    if (!this.xs) return;
    this.inputs.forEach((input, i) => {
      input.parentElement.style.left = `${this.xs[i]}px`;
    });
    this.fitInputs();
  }

  draw(full = false) {
    if (!this.chart || !this.years.length) return;
    // Hidden: drawn in full once it is shown (refresh)
    if (this.hidden()) { this.owed = true; return; }
    // Asked of it while hidden and not yet done: the years read again first
    if (this.owed) { this.align(); return; }
    // Nothing is drawn until the chart has given the years' positions
    if (!this.xs) { this.chart.clear(); this.placeInputs(); return; }
    this.chart.setOption(this.option(), full);
    this.updateInputs();
    if (full) this.placeInputs();
  }

  // ---------- editing ----------

  // Pixel → [year index, value in the data's units], or null outside the plot
  fromPixel(x, y) {
    if (!this.xs || !this.chart.containPixel('grid', [x, y])) return null;
    const [, v] = this.chart.convertFromPixel('grid', [x, y]);
    return [this.nearest(x), unscaled(v, this.spec())];
  }

  // The year whose x is nearest
  nearest(x) {
    let best = 0;
    this.xs.forEach((px, i) => { if (Math.abs(px - x) < Math.abs(this.xs[best] - x)) best = i; });
    return best;
  }

  // The point under the pointer, by distance to the drawn points
  hit(x, y) {
    if (!this.xs) return -1;
    let best = -1;
    let bestD = hitRadius();
    this.values.forEach((v, i) => {
      const [, py] = this.chart.convertToPixel('grid', [this.xs[i], this.display(v)]);
      const d = Math.hypot(this.xs[i] - x, py - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  clamp(v) {
    const s = this.spec();
    return Math.max(s.min, Math.min(s.max, v));
  }

  // What a drag gives a year, in steps of the parameter's rounding
  set(i, v) {
    const { round } = this.spec();
    this.values[i] = +this.clamp(Math.round(v / round) * round).toFixed(6);
  }

  holdYear(year) {
    if (this.onYear) this.onYear(year);
  }

  // The pointer on a point holds its year as a drag does; off it, the year
  // goes back to a field that has the keyboard, or is let go.
  hover(year) {
    if (year === this.hovered) return;
    this.hovered = year;
    if (year !== null) { this.holdYear(year); return; }
    const i = this.inputs.indexOf(document.activeElement);
    this.holdYear(i >= 0 ? this.years[i] : null);
  }

  // finished: false for one more move of a drag still going on, true for an
  // edit that is finished (a typed value, a point put back), 'drag' for the
  // end of a drag, whose last move may be in force already.
  changed(finished = false) {
    if (this.onValueChange) this.onValueChange(this.getValues(), finished);
  }

  bind() {
    const zr = this.chart.getZr();
    const el = this.chart.getDom();
    // Where a mouse event of the page is on the chart
    const onChart = event => {
      const box = el.getBoundingClientRect();
      return [event.clientX - box.left, event.clientY - box.top];
    };

    zr.on('mousedown', e => {
      // On a phone the points only show the course
      if (this.phone) return;
      const i = this.hit(e.offsetX, e.offsetY);
      if (i < 0) return;
      // A finger's drag brings no mouse press that would take the keyboard
      // from a row field: what was typed there is applied first, and the
      // drag's year is the one held from here on.
      this.leaveRow();
      this.frozenRange = this.range();
      const by = e.event || {};
      this.drag = { last: i, moved: false, start: [e.offsetX, e.offsetY],
        byMouse: !(by.zrByTouch || by.touches), before: [...this.values] };
      this.holdYear(this.years[i]);
    });

    const move = (x, y) => {
      const p = this.fromPixel(x, Math.max(this.chart.convertToPixel('grid', [0, this.frozenRange.hi])[1],
        Math.min(this.chart.convertToPixel('grid', [0, this.frozenRange.lo])[1], y)));
      if (!p) return;
      if (!this.drag.moved && Math.hypot(x - this.drag.start[0], y - this.drag.start[1]) < 3) return;
      this.drag.moved = true;
      const [i, v] = p;
      const from = this.drag.last;
      // Sideways: draw the course from the last year to this one
      if (i !== from) {
        const v0 = this.values[from];
        const step = i > from ? 1 : -1;
        for (let k = from + step; k !== i + step; k += step) {
          this.set(k, v0 + (v - v0) * (k - from) / (i - from));
        }
      } else {
        this.set(i, v);
      }
      this.drag.last = i;
      this.holdYear(this.years[i]);
      this.draw();
      this.changed();
    };

    const end = () => {
      if (!this.drag) return;
      const { last, moved } = this.drag;
      this.drag = null;
      this.frozenRange = null;
      this.hovered = null;
      this.holdYear(null);
      this.draw();
      if (moved) this.changed('drag');
      if (this.inputs[last]) this.inputs[last].classList.add('flash');
      setTimeout(() => this.inputs[last] && this.inputs[last].classList.remove('flash'), 400);
    };
    // A finger's drag is followed by the chart, which keeps getting a touch that
    // began on it. A mouse's is followed over the whole page: where there is a
    // touch screen as well, the chart hears nothing of a mouse outside itself.
    zr.on('mousemove', e => {
      if (!this.drag) {
        if (this.phone) { zr.setCursorStyle(this.xs ? 'pointer' : 'default'); return; }
        const i = this.hit(e.offsetX, e.offsetY);
        zr.setCursorStyle(i >= 0 ? 'ns-resize' : 'default');
        this.hover(i >= 0 ? this.years[i] : null);
      } else if (!this.drag.byMouse) {
        move(e.offsetX, e.offsetY);
      }
    });
    zr.on('globalout', () => { if (!this.drag) this.hover(null); });
    document.addEventListener('mousemove', event => {
      if (!this.drag || !this.drag.byMouse) return;
      // A mouse button that came up where the page could not see it (a menu,
      // another window) brings no mouseup: the mouse's next move with no button
      // down ends the drag.
      if (event.buttons === 0) end();
      else move(...onChart(event));
    }, true);
    zr.on('mouseup', end);
    document.addEventListener('mouseup', () => { if (this.drag && this.drag.byMouse) end(); }, true);
    zr.on('globalout', () => { if (this.drag && !this.drag.byMouse) end(); });
    // A touch the browser takes away never comes up: without this the editor
    // would go on drawing from where that drag stopped at the next touch.
    el.addEventListener('touchcancel', end);

    // Listened for on the chart's own element: ECharts passes over every mouse
    // event for a moment after a touch, a double tap's dblclick among them.
    el.addEventListener('dblclick', event => {
      if (this.phone) return;
      this.restore(this.hit(...onChart(event)));
    });

    // On a phone a tap anywhere over a year in the editor picks it for the one
    // field, which takes the keyboard at once.
    zr.on('click', e => {
      if (!this.phone || !this.xs) return;
      this.pick(this.nearest(e.offsetX), { focus: true });
    });
    // The browser follows a tap with a mouse press of its own, on the canvas,
    // which would take the keyboard straight back from the field just focused.
    el.addEventListener('touchend', event => {
      if (this.phone && event.cancelable) event.preventDefault();
    });
  }
}
