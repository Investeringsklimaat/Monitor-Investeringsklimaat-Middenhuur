// editor-fit.js - Where the curve editor's years stand, and how its value
// fields fit between them.
//
// The timeline frame decides where each year stands (timeline-frame.js), for
// the chart and the editor alike. The editor has the chart's width and takes
// those positions as they are, only moved from the window's x into its own
// box, so the two cannot drift apart whatever a width, a label or an inset
// does. What is left to decide here is
// what fits at the spacing the chart gives: on a phone the years stand too
// close to drag a point or to type under each one, so the editor takes a tap
// on a year and one field for it; from a tablet up every year has its field
// and its year, in a smaller font where the spacing is tight. Wherever the page
// is laid out as on a phone (layout.js) the editor works as on one too, so the
// groups and the editor change together. No field is ever
// left out: the editor shows its figures short enough for that (the sale price
// in thousands of euros, curve-editor.js).
//
// Pure: the curve editor measures, this decides, and the tests ask the same.

// Under this spacing between two years (px) the editor works as on a phone:
// about the year spacing of the chart on a phone's width.
export const PHONE_SPACING = 28;
// A value field's type size, at most, and the least the row is set in
export const FONT_MAX = 11;
export const FONT_MIN = 8;
// The widest a year's value field is, the least room between two, and the room
// its border and padding take from the number
const CELL_MAX = 42;
const CELL_GAP = 1;
const CELL_INSET = 4;

/** The chart's years, from the window's x into the editor's own box. */
export function localPositions(xs, left) {
  if (!Array.isArray(xs) || !xs.length || !Number.isFinite(left)) return null;
  if (!xs.every(Number.isFinite)) return null;
  return xs.map(x => x - left);
}

/**
 * The editor's plot frame for a box `width` px wide: the plot fills the box
 * and its x axis counts the box's own pixels, so a year drawn at a local x
 * from localPositions stands where the chart drew it.
 */
export function editorPlot(width) {
  return {
    grid: { left: 0, right: 0, top: 10, bottom: 6 },
    xAxis: {
      type: 'value',
      min: 0,
      max: width,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
      splitLine: { show: false },
    },
  };
}

/** The least distance between two neighbouring years, or Infinity for one. */
export function spacingOf(xs) {
  if (!Array.isArray(xs) || xs.length < 2) return Infinity;
  let least = Infinity;
  for (let i = 1; i < xs.length; i++) least = Math.min(least, Math.abs(xs[i] - xs[i - 1]));
  return least;
}

/**
 * Whether the editor works as on a phone: in the page's phone layout
 * (phoneLayout, from layout.js), or where the years stand too close.
 */
export function isPhone(spacing, phoneLayout = false) {
  return Boolean(phoneLayout) || (Number.isFinite(spacing) && spacing < PHONE_SPACING);
}

/** The width of a year's value field where the years stand `band` px apart. */
export function cellWidth(band) {
  return Number.isFinite(band) && band > 0 ? Math.min(CELL_MAX, Math.floor(band - CELL_GAP)) : CELL_MAX;
}

/**
 * How the value fields fit at a year spacing: { width, font }.
 *
 * widest: the widest of the values as the fields show them, in px at
 * FONT_MAX. Every year keeps its field, as wide as the spacing allows, in the
 * full font where the widest value fits and in a smaller one where it does
 * not, never under FONT_MIN (a single field whose own number is still longer
 * is set smaller on its own by the editor). The field never asks for more
 * room than the spacing gives.
 */
export function fieldFit(band, widest) {
  const need = Number.isFinite(widest) && widest > 0 ? widest : 0;
  const width = cellWidth(band);
  const room = width - CELL_INSET;
  const font = need ? Math.min(FONT_MAX, (FONT_MAX * room) / need) : FONT_MAX;
  return { width, font: Math.max(FONT_MIN, Math.floor(Math.max(font, 0) * 4) / 4) };
}

/**
 * Every how many years a label `labelWidth` px wide can stand at this spacing:
 * for a phone's row of years only, which holds no fields.
 */
export function labelStep(band, labelWidth) {
  if (!(band > 0) || !(labelWidth > 0)) return 1;
  return Math.max(1, Math.ceil((labelWidth + 4) / band));
}

/** Whether year `i` keeps its field or label when every `step`th one shows. */
export function keeps(i, step) {
  return step <= 1 || i % step === 0;
}
