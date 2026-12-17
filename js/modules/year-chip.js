// year-chip.js - A year as a small chip: the year pinned dark with its ×,
// which lets it go; any other year plain. The chart's head row (chart.js) and
// the slim bar (cards.js) each draw their own with it.

import i18n, { CARDS_TEXT } from '../i18n.js';

const text = () => CARDS_TEXT[i18n.getCurrentLanguage() === 'nl' ? 'nl' : 'en'];

function el(tag, cls, content) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (content !== undefined) node.textContent = content;
  return node;
}

/**
 * The pinned year with its ×. onUnpin(event) runs on a click; a click from
 * the keyboard (Enter or Space) has event.detail 0. muted: the pinned year
 * while another is shown.
 */
export function pinChip(year, { muted = false, onUnpin }) {
  const t = text();
  const chip = el('button', `hv-year-chip pinned${muted ? ' muted' : ''}`);
  chip.type = 'button';
  chip.setAttribute('aria-label', t.unpin);
  chip.title = t.unpin;
  chip.append(el('span', 'hv-year-num', String(year)), el('span', 'hv-year-x', '×'));
  chip.addEventListener('click', event => onUnpin(event));
  return chip;
}

/** A year shown, not pinned. */
export function plainChip(year) {
  return el('span', 'hv-year-chip', String(year ?? ''));
}
