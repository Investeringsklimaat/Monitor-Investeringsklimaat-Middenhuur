// utils.js - Utility functions

import { roundTo } from './shown.js';

// Text made safe to put into HTML: & < > " escaped, null and undefined as ''.
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Show loading indicator
export function showLoading() {
  document.body.classList.add('loading');
}

// Hide loading indicator
export function hideLoading() {
  document.body.classList.remove('loading');
}

// Show calculating indicator
export function showCalculating() {
  document.body.classList.add('calculating');
}

// Hide calculating indicator
export function hideCalculating() {
  document.body.classList.remove('calculating');
}

// A number as the reader typed it, or NaN where there is none.
//
// It is read the way the page's language writes one: in Dutch a point stands
// between the thousands and a comma before the decimals, in English the other
// way round. Where that gives no number, or one outside the range the field
// holds, and the other way gives one inside it, the other way is what was
// meant: "4.25" on the Dutch page is a rate, and so is "4.250".
export function readNumber(text, language, min, max) {
  const typed = (text.replace(/[\s€%]/g, '').replace('−', '-').match(/^[-+]?[\d.,]*\d/) || [''])[0];
  const read = (thousands, decimal) => {
    const parts = typed.match(new RegExp(
      `^([-+]?)([1-9]\\d{0,2}(?:\\${thousands}\\d{3})+|\\d*)(?:\\${decimal}(\\d+))?$`));
    if (!typed || !parts) return NaN;
    const [, sign, whole, decimals = ''] = parts;
    return Number(`${sign}${whole.split(thousands).join('')}.${decimals}0`);
  };
  const holds = value => value >= min && value <= max;
  const own = language === 'en' ? read(',', '.') : read('.', ',');
  const other = language === 'en' ? read('.', ',') : read(',', '.');
  return Number.isNaN(own) || (!holds(own) && holds(other)) ? other : own;
}

// Watch an element's size and run something when it changes.
//
// A chart measures its container when it is created or resized. A tab that is
// not the one on screen has no width to measure, so a chart created or resized
// while its tab is hidden comes back a hundred pixels wide and stays that way
// when the tab is shown again. Measuring nothing is skipped, and showing a
// pane again is a size change like any other, so the chart is told to measure
// itself once it has a width. Hiding is noted as a size of its own (zero), so
// that a pane shown again at the very width it had before is still reported:
// whatever was skipped while it was hidden is done then.
export function watchSize(element, run) {
  if (!element) return () => {};
  const size = () => `${element.clientWidth}x${element.clientHeight}`;
  let seen = size();
  const measure = () => {
    const now = size();
    if (now === seen) return;
    seen = now;
    if (!element.clientWidth) return;
    run();
  };
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }
  window.addEventListener('resize', measure);
  return () => window.removeEventListener('resize', measure);
}

// ---------------------------------------------------------------------------
// Numbers as the page's language writes them: a comma before the decimals in
// Dutch, a point in English, and the thousands grouped only where asked for.

export const MINUS = '−';

export function localeOf(language) {
  return language === 'en' ? 'en-GB' : 'nl-NL';
}

// decimals: the fixed number of decimals; maxDecimals, when larger, lets more
// through. grouping: thousands separators.
export function formatNumber(value, decimals, language,
  { grouping = false, maxDecimals = decimals } = {}) {
  if (!Number.isFinite(value)) return '—';
  // Rounded by the page's one rule (shown.js) before it is written, so every
  // place gives the same figure for the same value.
  const most = Math.max(decimals, maxDecimals);
  const body = Math.abs(roundTo(value, most)).toLocaleString(localeOf(language), {
    minimumFractionDigits: decimals, maximumFractionDigits: most,
    useGrouping: grouping,
  });
  // A value that rounds to zero is shown without a sign.
  return value < 0 && Number(body.replace(/[^\d]/g, '')) !== 0 ? MINUS + body : body;
}

// With its sign always: "+0,12", "−0,40", and "0,00" for what rounds to zero.
export function formatSigned(value, decimals, language) {
  const body = formatNumber(value, decimals, language);
  if (body === '—' || body.startsWith(MINUS) || Number(body.replace(/[^\d]/g, '')) === 0) return body;
  return `+${body}`;
}
