// timeline-frame.js - The frame the chart, the curve editor and the year
// guide share: where each year stands across it.
//
// The chart's plot, the editor's points and fields and the guide between them
// stand at one x for a year. That x is worked out here, once, from the frame's
// own width and what the chart draws (its view and the range of its y axis),
// and never read back from a drawing:
//   left  the y axis's widest figure + Y_LABEL_GAP, at least PLOT_LEFT_MIN
//         (the editor's own figures need that room left of the first year)
//   right 62 px in the line view (room for the end labels), 58 px in the box view
//   band  (width − left − right) / years
//   x(i)  left + band × (i + ½), the middle of year i's band
// The chart takes left and right as its plot's insets, so ECharts draws each
// year where this says; the editor and the guide take the x's (positions).

import i18n from '../i18n.js';
import { MONO } from './theme.js';
import { formatNumber } from './utils.js';

export const PLOT_LEFT_MIN = 36;
export const Y_LABEL_GAP = 8;
export const Y_LABEL_SIZE = 11;
export const GRID_RIGHT = { line: 62, boxplot: 58 };

// The y axis's figures, in the page's language: whole percentages, as the axis
// steps by 2.
export const yLabel = v => `${formatNumber(v, 0, i18n.getCurrentLanguage(), { maxDecimals: 2 })}%`;

let measureCtx = null;
function textWidth(text) {
  if (measureCtx === null) {
    try { measureCtx = document.createElement('canvas').getContext('2d') || false; } catch (e) { measureCtx = false; }
  }
  // Without a canvas to measure in: a monospace figure is 0.6 of its size
  if (!measureCtx) return text.length * Y_LABEL_SIZE * 0.6;
  measureCtx.font = `${Y_LABEL_SIZE}px ${MONO}`;
  return measureCtx.measureText(text).width;
}

/**
 * Where the plot starts for a y axis from min to max in steps of 2, and the
 * gap its figures keep from the plot: the widest figure starts at the frame's
 * left edge.
 */
export function yLabelRoom(min, max) {
  let widest = 0;
  for (let v = min; v <= max + 1e-9; v += 2) widest = Math.max(widest, textWidth(yLabel(v)));
  widest = Math.ceil(widest);
  const left = Math.max(PLOT_LEFT_MIN, widest + Y_LABEL_GAP);
  return { left, margin: left - widest };
}

/**
 * The layout across a frame of width px for count years, in the frame's own
 * pixels: { left, right, margin, band, xs }.
 */
export function timelineLayout({ width, count, view, yMin, yMax }) {
  const { left, margin } = yLabelRoom(yMin, yMax);
  const right = GRID_RIGHT[view] ?? GRID_RIGHT.line;
  const band = count ? Math.max(0, width - left - right) / count : 0;
  return { left, right, margin, band, xs: Array.from({ length: count }, (_, i) => left + band * (i + 0.5)) };
}

/**
 * The page's frame: element is the chart's own box, whose width the years
 * share. The chart tells it what it drew (drawn), and it tells the editor and
 * the guide (onLayout) where the years stand now (positions).
 */
export function createTimelineFrame(element) {
  let state = null;   // { count, view, yMin, yMax, top } of the chart's drawing
  const listeners = [];

  return {
    /**
     * The chart drew, its plot moved or the frame changed width: count years
     * in view over yMin..yMax, the plot's top at top px in the frame.
     */
    drawn(next) {
      state = next ? { ...next } : null;
      listeners.forEach(fn => fn());
    },

    /**
     * Where each year stands, in the window's pixels: { xs, top }, top the
     * plot's top, where the guide ends. Null while there is no drawing or
     * the frame has no width (its tab hidden).
     */
    positions() {
      if (!state || !element) return null;
      const width = element.clientWidth;
      if (!(width > 0)) return null;
      const box = element.getBoundingClientRect();
      const { xs } = timelineLayout({ width, ...state });
      return { xs: xs.map(x => box.left + x), top: box.top + state.top };
    },

    /** fn() runs each time the years may stand elsewhere. */
    onLayout(fn) {
      listeners.push(fn);
    },
  };
}
