// curve-editor.js - Per-year values of one parameter as a line you edit on the
// chart, in place of the row of vertical sliders.
//
// An input control, kept quiet next to the IRR chart: a thin grey line for the
// data as published, small handles for the values the model uses, and only the
// edited years in dark ink with the gap shaded. Press a handle and drag to move
// that year; keep the button down and move sideways to draw the course over
// several years; double-click a handle to give it back its published value.
// Under each handle its value is always an editable number: Tab moves to the
// next year, Enter applies.
//
// Same interface as the VerticalSliders it replaces (setData, getValues,
// resetValues), so every edit goes through the existing time-variant path
// (/apply_parameter_changes) and the results are the ones the sliders gave.

import i18n from '../i18n.js';
import { MONO } from './theme.js';
import { readNumber, watchSize, formatNumber } from './utils.js';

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
// The plot's own margins where it does not stand under the chart's years
const OWN_GRID = { left: 52, right: 12 };

// Range, a drag's rounding and display per parameter, in the units the server
// sends (CPB inflation as a decimal, the rest as shown). A typed value is not
// rounded.
const SPECS = {
  mortgage_rate: { min: 0, max: 15, round: 0.01, decimals: 2, unit: '%', scale: 1 },
  monthly_rent: { min: 300, max: 4000, round: 1, decimals: 0, unit: '€', scale: 1 },
  cpb_inflation: { min: -0.02, max: 0.15, round: 0.001, decimals: 1, unit: '%', scale: 100 },
  property_price: { min: 50000, max: 1500000, round: 500, decimals: 0, unit: '€', scale: 1 },
  transfer_tax: { min: 0, max: 20, round: 0.1, decimals: 1, unit: '%', scale: 1 },
};
const FALLBACK = { min: -1e9, max: 1e9, round: 0.01, decimals: 2, unit: '', scale: 1 };

// px from a point that counts as pressing it; wider for a finger
const HIT_RADIUS = window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 26 : 16;

export class CurveEditor {
  // onYear, when given, hears of the year a drag or a focused field holds, and
  // of null when the drag ends or the field is left.
  constructor(container, onValueChange, getOriginal, onYear = null) {
    this.container = container;
    this.onValueChange = onValueChange;
    this.getOriginal = getOriginal;
    this.onYear = onYear;
    this.years = [];
    this.values = [];
    this.paramType = '';
    this.chart = null;
    this.drag = null;
    this.frozenRange = null;
    this.inputs = [];
    // The year the page shows (the cards' year), marked here as in the chart
    this.current = null;
    // The year the pointer is on, while no point is dragged
    this.hovered = null;
    // Where the plot stands: under the chart's years (getEdges gives them) or
    // in its own margins
    this.getEdges = null;
    this.grid = { ...OWN_GRID };

    document.addEventListener('languageChanged', () => this.draw());
  }

  spec() {
    return SPECS[this.paramType] || FALLBACK;
  }

  original() {
    const values = this.getOriginal ? this.getOriginal() : null;
    return Array.isArray(values) && values.length === this.values.length ? values : [...this.values];
  }

  setData(years, values, paramType) {
    this.years = [...years];
    this.values = [...values];
    this.paramType = paramType;
    this.frozenRange = null;
    this.ensureChart();
    this.buildInputs();
    this.draw(true);
    this.align();
  }

  getValues() {
    return [...this.values];
  }

  // The years the reader actually moved, and nothing else. What the editor
  // holds for the other years is the data as it was when the editor read it,
  // and sending that back would pin it: a data choice made in the meantime
  // would be overwritten by a series the reader never touched.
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

  resetValues(originalValues) {
    this.values = [...originalValues];
    this.frozenRange = null;
    this.draw();
  }

  // The year the page shows: a larger hollow point, its value cell marked.
  setCurrentYear(year) {
    const next = year === null || year === undefined ? null : String(year);
    if (next === this.current) return;
    this.current = next;
    this.draw();
  }

  // getEdges() gives the window's x of where the chart's first year band
  // begins and the last one ends, and its number of years. Where the editor
  // has the same years and is not scrolled sideways, its plot takes the same
  // margins, so each year stands under the chart's. Where it is scrolled (a
  // phone), the years cannot stand under each other, but its plot still starts
  // where the chart's does, so both have one left edge.
  alignTo(getEdges) {
    this.getEdges = getEdges;
    this.align();
  }

  align() {
    if (!this.chart) return;
    let next = { ...OWN_GRID };
    const edges = this.getEdges ? this.getEdges() : null;
    const box = this.chart.getDom().getBoundingClientRect();
    const scrolled = this.container.scrollWidth > this.container.clientWidth + 1;
    if (edges && box.width && edges.count === this.years.length) {
      const left = Math.round((edges.left - box.left) * 100) / 100;
      const right = Math.round((box.right - edges.right) * 100) / 100;
      // Room left for the axis's figures, and the plot inside the box
      if (!scrolled && left >= 40 && right >= 0) next = { left, right };
      // Measured as if not scrolled, so scrolling does not move the plot. The
      // box has already moved left by the scroll, which `left` holds; it is
      // taken off again here, or each redraw while scrolled would push the
      // plot further right and squeeze the years into what is left of it.
      const atStart = Math.round((left - this.container.scrollLeft) * 100) / 100;
      if (scrolled && atStart >= 40) next = { left: atStart, right: OWN_GRID.right };
    }
    if (next.left === this.grid.left && next.right === this.grid.right) return;
    this.grid = next;
    this.draw(true);
  }

  // A year's point in the window's pixels, for the guide to the chart
  pointAt(year) {
    if (!this.chart) return null;
    const i = this.years.findIndex(y => String(y) === String(year));
    if (i < 0) return null;
    const box = this.chart.getDom().getBoundingClientRect();
    const [x, y] = this.chart.convertToPixel('grid', [i, this.display(this.values[i])]);
    return { x: box.left + x, y: box.top + y };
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
    this.chart = echarts.init(el, null, { renderer: 'canvas' });
    watchSize(el, () => {
      if (!this.chart) return;
      this.chart.resize();
      this.align();
      this.placeInputs();
    });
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

    return {
      animation: false,
      textStyle: { fontFamily: MONO },
      grid: { left: this.grid.left, right: this.grid.right, top: 10, bottom: 6 },
      tooltip: { show: false },
      xAxis: {
        type: 'category',
        data: this.years.map(String),
        boundaryGap: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
        splitLine: { show: false },
      },
      yAxis: {
        type: 'value',
        min: lo,
        max: hi,
        scale: true,
        splitNumber: 3,
        axisLine: { show: false },
        axisLabel: {
          color: '#9a9a9a', fontFamily: MONO, fontSize: 10,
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
            return {
              type: 'polygon',
              shape: { points: [api.coord([i, orig[i]]), api.coord([i + 1, orig[i + 1]]),
                api.coord([i + 1, cur[i + 1]]), api.coord([i, cur[i]])] },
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
          data: orig,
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
            const current = String(this.years[i]) === this.current;
            return {
              value: v,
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
          emphasis: { scale: 1.3 },
          cursor: 'ns-resize',
        },
      ],
    };
  }

  // ---------- the numbers under the handles ----------

  buildInputs() {
    this.row.innerHTML = '';
    const s = this.spec();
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

      const apply = () => {
        // The text as it was shown is no edit: a published value can have more
        // decimals than its field shows.
        if (input.value === this.shown(i, true) || input.value === this.shown(i)) return;
        const v = readNumber(input.value, i18n.getCurrentLanguage(), s.min * s.scale, s.max * s.scale);
        if (!Number.isFinite(v)) { this.updateInputs(true); return; }
        const next = this.clamp(v / s.scale);
        if (next === this.values[i]) { this.updateInputs(true); return; }
        this.values[i] = next;
        this.draw();
        // The field still has the keyboard, so draw() leaves its text alone;
        // it has to show the value the curve took, which is within range.
        this.updateInputs(true);
        this.changed(true);
      };
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); apply(); input.select(); }
        if (e.key === 'Escape') { e.preventDefault(); this.updateInputs(true); input.select(); }
      });
      input.addEventListener('change', apply);
      // While it has the keyboard the field holds the plain number, without
      // thousands separators; away from it, the number as the page writes it.
      input.addEventListener('focus', () => {
        input.value = this.shown(i, true);
        input.select();
        this.holdYear(year);
      });
      input.addEventListener('blur', () => {
        this.holdYear(null);
        this.updateInputs();
      });
      return input;
    });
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
      input.classList.toggle('edited', edited);
      input.parentElement.classList.toggle('edited', edited);
      input.parentElement.classList.toggle('current', String(this.years[i]) === this.current);
      const focused = document.activeElement === input;
      if (!force && focused) return;
      input.value = this.shown(i, focused);
      // Six characters fill the field; a longer number is set smaller
      const { length } = input.value;
      input.style.fontSize = length > 6 ? `${Math.max(7, 66 / length)}px` : '';
    });
  }

  placeInputs() {
    if (!this.chart || !this.inputs.length) return;
    this.inputs.forEach((input, i) => {
      const [x] = this.chart.convertToPixel('grid', [i, 0]);
      input.parentElement.style.left = `${x}px`;
    });
  }

  draw(full = false) {
    if (!this.chart || !this.years.length) return;
    this.chart.setOption(this.option(), full);
    this.updateInputs();
    if (full) this.placeInputs();
  }

  // ---------- editing ----------

  // Pixel → [year index, value in the server's units], or null outside the plot
  fromPixel(x, y) {
    if (!this.chart.containPixel('grid', [x, y])) return null;
    const [ix, v] = this.chart.convertFromPixel('grid', [x, y]);
    const i = Math.max(0, Math.min(this.years.length - 1, Math.round(ix)));
    return [i, v / this.spec().scale];
  }

  // The point under the pointer, by distance to the drawn points
  hit(x, y) {
    let best = -1;
    let bestD = HIT_RADIUS;
    this.values.forEach((v, i) => {
      const [px, py] = this.chart.convertToPixel('grid', [i, this.display(v)]);
      const d = Math.hypot(px - x, py - y);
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
      const i = this.hit(e.offsetX, e.offsetY);
      if (i < 0) return;
      this.frozenRange = this.range();
      const by = e.event || {};
      this.drag = { last: i, moved: false, start: [e.offsetX, e.offsetY],
        byMouse: !(by.zrByTouch || by.touches) };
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
      const i = this.hit(...onChart(event));
      if (i < 0 || !this.edited(i)) return;
      this.values[i] = this.original()[i];
      this.draw();
      this.changed(true);
    });
  }
}
