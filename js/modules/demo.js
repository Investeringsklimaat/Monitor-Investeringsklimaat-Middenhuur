// demo.js - Demo mode: what an element does, said beside it.
//
// On by default, and the reader turns it off in the header. With the pointer
// on an element that has a hint, the hint stands in the empty margin beside the
// page, joined to the element by a thin line ending in a dot, the way a comment
// sits beside a document. Where the margin is too narrow for a note, the note
// stands right beside the element instead, or above or below a wide one, still
// joined to it.
//
// A phone has no margin and no hover. There the first tap on such an element
// shows its hint over the page, once, and the next tap puts it away: a tap,
// on the hint too, still does what a tap on the page there does.
//
// The notes are fixed to the window and laid over the page, outside its flow,
// so no container changes size and no chart redraws because of them. They take
// no pointer: a press on one goes to what lies under it.
//
// Every note goes by itself after its reading time (readingTime), and comes
// back only on a new hover or focus. The notes of the curve editor and of the
// chart stand in one place whichever point is under the pointer: in the margin
// right of the frame, level with the top of the editor or chart, or where that
// margin is too narrow, and on a phone, over the editor's or chart's own note at
// its upper edge. Once gone they stay away until the reader picks another
// parameter or turns the explanations off and on; a drag or a typed value in
// the editor puts the editor's note away at once.

import i18n, { DEMO_TEXT } from '../i18n.js';
import { esc } from './utils.js';

const STORE = 'hvDemo';
const NOTE_WIDTH = 220;
const MIN_NOTE = 132;        // a note narrower than this is too narrow to read
const GAP = 12;
// The fixed notes in the margin right of the frame.
const MARGIN_GAP = 6;        // from the frame
const MARGIN_EDGE = 4;       // from the window's edge
const MARGIN_MIN = 110;      // narrower than this, the note goes over the frame's own note
const MARGIN_MAX = 170;

// How long a note stays up: about 60 ms a character, 4 to 10 seconds.
export function readingTime(text) {
  return Math.min(10000, Math.max(4000, 60 * String(text || '').length));
}

// The hints that stand in one fixed place, by the part of the page they are about.
const FIXED = { curveDrag: 'editor', curveNumber: 'editor', chartYear: 'chart' };

// Which elements have a hint, by the name the text is kept under in i18n.js.
// The first selector that matches, walking out from the pointer, wins, so an
// element inside another one with a hint says its own.
export const HINTS = [
  { id: 'pageTitle', selector: ".hv-title-main" },
  { id: 'typeButton', selector: ".hv-types .investor-preset-btn" },
  { id: 'typeSummary', selector: "#type-summary" },
  { id: 'chartPin', selector: "#chart-pin .hv-year-chip" },
  { id: 'chartYear', selector: "#returnChart" },
  // Not on a phone, where the editor's points cannot be dragged
  { id: 'curveDrag', selector: "#vertical-sliders-container:not(.curve-editor-phone) .curve-editor-chart" },
  { id: 'curveNumber', selector: "#vertical-sliders-container .curve-editor-num" },
  { id: 'resetAll', selector: "#reset-defaults" },
  { id: 'groupMarket', selector: ".ig-group-tab[data-group='market']" },
  { id: 'groupInvestor', selector: ".ig-group-tab[data-group='investor']" },
  { id: 'groupModel', selector: ".ig-group-tab[data-group='model']" },
  { id: 'inputLocked', selector: "#ig-investor .ig-input.ig-locked, #ig-investor .ig-input.ig-locked *" },
  // A control switched off (the rent spread with CPB-based growth off) has no
  // hint: it would tell the reader to drag or type where nothing responds.
  { id: 'inputReset', selector: ".ig-reset:not(:disabled)" },
  { id: 'inputSlider', selector: ".ig-range:not(:disabled)" },
  { id: 'inputValue', selector: ".ig-num:not(:disabled)" },
  { id: 'inputSwitch', selector: ".ig-switch" },
  { id: 'demoToggle', selector: "#demo-toggle" },
  // The terms, where the page names them: the cards' titles, the chart's
  // legend (through a stand-in, see legendHit), the DCF model's labels and the
  // loan share in Investor. The fourth card as a whole says what its tick is.
  { id: 'termIrr', selector: "[data-term='irr']" },
  { id: 'termCapm', selector: "[data-term='capm']" },
  { id: 'termBeta', selector: "[data-term='beta']" },
  { id: 'termLiq', selector: "[data-term='liq']" },
  { id: 'termLtv', selector: "[data-term='ltv']" },
  { id: 'typesTick', selector: ".hv-card-types" },
];

// The terms inside a running text: each one in a span of its own that carries
// its hint, the rest as it is. Only IRR and the CAPM norm stand inside longer
// titles; the other terms are a label of their own and carry data-term whole.
const TERM_WORDS = /\bIRR\b|\bCAPM(?:[- ][Nn]orm)?\b/g;
function termParts(text) {
  const parts = [];
  let at = 0;
  for (const match of String(text).matchAll(TERM_WORDS)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    parts.push({ text: match[0], term: match[0] === 'IRR' ? 'irr' : 'capm' });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}
export function termHtml(text) {
  return termParts(text).map(part => (part.term
    ? `<span class="hv-term" data-term="${part.term}">${esc(part.text)}</span>` : esc(part.text))).join('');
}
export function termNodes(text) {
  return termParts(text).map(part => {
    if (!part.term) return document.createTextNode(part.text);
    const span = document.createElement('span');
    span.className = 'hv-term';
    span.dataset.term = part.term;
    span.textContent = part.text;
    return span;
  });
}

// The chart's legend is drawn on its canvas, so the pointer is on no element
// of its own there. Each term has a stand-in: an empty element laid over the
// legend item the pointer is on, inside the chart, taking no pointer, which
// the note is placed by and points at.
let legendItemsAt = null;    // (x, y) => { term, left, top, width, height } in the chart's pixels, or null
const proxies = {};
export function setLegendLookup(fn) {
  legendItemsAt = fn;
}
function legendHit(node, x, y) {
  if (!legendItemsAt || x === undefined || !(node instanceof Element)) return null;
  const dom = node.closest('#returnChart');
  if (!dom) return null;
  const box = dom.getBoundingClientRect();
  const item = legendItemsAt(x - box.left, y - box.top);
  if (!item) return null;
  const id = item.term === 'irr' ? 'termIrr' : 'termCapm';
  if (!textOf(id)) return null;
  let proxy = proxies[item.term];
  if (!proxy || proxy.parentElement !== dom) {
    proxy = document.createElement('span');
    proxy.className = 'demo-legend-proxy';
    proxy.setAttribute('aria-hidden', 'true');
    dom.appendChild(proxy);
    proxies[item.term] = proxy;
  }
  Object.assign(proxy.style, {
    left: `${item.left}px`, top: `${item.top}px`, width: `${item.width}px`, height: `${item.height}px`,
  });
  return { target: proxy, id };
}
const isProxy = el => Boolean(el && el.classList && el.classList.contains('demo-legend-proxy'));

let on = true;
let active = null;           // { target, id }
let note = null;
let leader = null;
let showTimer = null;
let pendingHit = null;       // the element a note is about to be shown for
let passedOver = null;       // the element the pointer is on while a focus note holds
let passTimer = null;
// The plan's own walkthrough is the introduction while it runs.
const walking = () => Boolean(document.querySelector('.pw-card'));
let hideTimer = null;
let frame = null;
const seen = new Set();      // on a phone, each hint once per visit
const dismissed = new Set(); // 'editor', 'chart': gone after their time, until a new parameter or a new start
let readTimer = null;
let expired = null;          // the element whose note has had its time, while the pointer is still on it

const lang = () => (i18n.getCurrentLanguage() === 'en' ? 'en' : 'nl');
// The width the page is laid out in, without a scrollbar that takes room.
const viewWidth = () => document.documentElement.clientWidth || window.innerWidth;
// A touch screen taps: a hint that says "click" has a version for it.
const touch = () => window.matchMedia('(hover: none)').matches
  || window.matchMedia('(pointer: coarse)').matches;
const textOf = id => {
  const words = DEMO_TEXT[lang()] || {};
  return (touch() && words[`${id}Touch`]) || words[id] || '';
};
const narrow = () => document.documentElement.clientWidth < 700 || window.matchMedia('(hover: none)').matches;

function hintAt(node, x, y) {
  const legend = legendHit(node, x, y);
  if (legend) return legend;
  for (let el = node; el && el !== document.body; el = el.parentElement) {
    if (!(el instanceof Element)) continue;
    for (const hint of HINTS) {
      if (el.matches(hint.selector) && textOf(hint.id)) return { target: el, id: hint.id };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Beside the page.

function ensureLayers() {
  if (!note) {
    note = document.createElement('div');
    note.className = 'demo-note';
    note.setAttribute('role', 'note');
    note.hidden = true;
    document.body.appendChild(note);
  }
  if (!leader) {
    leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    leader.setAttribute('class', 'demo-leader');
    leader.setAttribute('aria-hidden', 'true');
    leader.style.display = 'none';
    document.body.appendChild(leader);
  }
}

function place() {
  frame = null;
  if (!active || !note) return;
  if (!document.contains(active.target) || !active.target.getClientRects().length) { hide(true); return; }
  const box = active.target.getBoundingClientRect();
  const point = active.x !== undefined ? { x: active.x, y: active.y } : null;
  if (!inSight(active.target, box, point)) {
    // Out of sight for now; it comes back with the element, while the pointer
    // or the focus is still on it.
    conceal();
    return;
  }
  note.hidden = false;
  if (FIXED[active.id]) { placeFixed(FIXED[active.id]); return; }
  note.classList.remove('demo-margin', 'demo-fixed');
  unfit();

  const page = document.body.getBoundingClientRect();
  // Level with the element, or with the pointer on a tall one.
  const follow = active.y !== undefined && box.height > 120;
  const anchorY = Math.min(box.bottom - 4, Math.max(box.top + 4,
    follow ? active.y : box.top + box.height / 2));
  const anchorX = active.x !== undefined && box.width > 240
    ? Math.min(box.right - 4, Math.max(box.left + 4, active.x)) : box.left + box.width / 2;

  // In the margin nearer the element if it has room, else in the other one.
  const margin = side => (side === 'left' ? page.left : viewWidth() - page.right) - 2 * GAP;
  const near = anchorX < viewWidth() / 2 ? 'left' : 'right';
  const far = near === 'left' ? 'right' : 'left';
  const side = margin(near) >= MIN_NOTE ? near : (margin(far) >= MIN_NOTE ? far : null);

  let left;
  let top;
  let from;
  let to;
  if (side) {
    const width = Math.min(NOTE_WIDTH, margin(side));
    note.style.width = `${width}px`;
    const height = note.offsetHeight;
    left = side === 'left' ? page.left - GAP - width : page.right + GAP;
    top = Math.min(window.innerHeight - height - 8, Math.max(8, anchorY - height / 2));
    from = { x: side === 'left' ? left + width : left, y: Math.min(top + height - 6, Math.max(top + 6, anchorY)) };
    to = { x: side === 'left' ? box.left : box.right, y: anchorY };
  } else {
    // No margin: right beside the element, or above or below a wide one.
    const width = NOTE_WIDTH;
    note.style.width = `${width}px`;
    const height = note.offsetHeight;
    const rightRoom = viewWidth() - box.right - GAP - 8;
    const leftRoom = box.left - GAP - 8;
    // A year's value in the curve editor has the other years' values on either
    // side of it: its note goes below the row, under the years too.
    const row = active.id === 'curveNumber';
    const rowBox = row && active.target.closest('.curve-editor-values');
    const under = rowBox ? rowBox.getBoundingClientRect().bottom : box.bottom;
    // Beside the element only where the note covers no other control there:
    // a type tab's note would lie over the next tab.
    const besideClear = onRight => {
      const x = onRight ? box.right + GAP : box.left - GAP - width;
      const y = Math.min(window.innerHeight - height - 8, Math.max(8, anchorY - height / 2));
      return !coversControl({ left: x, top: y, right: x + width, bottom: y + height }, active.target);
    };
    const rightOk = rightRoom >= width && besideClear(true);
    const leftOk = leftRoom >= width && besideClear(false);
    if (!row && (rightOk || leftOk)) {
      const onRight = rightOk && (rightRoom >= leftRoom || !leftOk);
      left = onRight ? box.right + GAP : box.left - GAP - width;
      top = Math.min(window.innerHeight - height - 8, Math.max(8, anchorY - height / 2));
      from = { x: onRight ? left : left + width, y: Math.min(top + height - 6, Math.max(top + 6, anchorY)) };
      to = { x: onRight ? box.right : box.left, y: anchorY };
    } else {
      left = Math.min(viewWidth() - width - 8, Math.max(8, anchorX - width / 2));
      const roomBelow = window.innerHeight - box.bottom >= height + GAP + 8;
      const roomAbove = box.top >= height + GAP + 8;
      // Below, unless only above has room, or below would cover a control and
      // above would not.
      const clear = y => !coversControl({ left, top: y, right: left + width, bottom: y + height },
        active.target);
      let below = row || roomBelow || !roomAbove;
      if (!row && below && roomAbove && !clear(under + GAP) && clear(box.top - GAP - height)) below = false;
      top = below ? Math.min(window.innerHeight - height - 8, under + GAP)
        : Math.max(8, box.top - GAP - height);
      from = { x: Math.min(left + width - 6, Math.max(left + 6, anchorX)), y: below ? top : top + height };
      to = { x: anchorX, y: below ? box.bottom : box.top };
    }
  }
  note.style.left = `${left}px`;
  note.style.top = `${top}px`;
  const fromX = from.x;
  const fromY = from.y;
  const toX = to.x;
  const toY = to.y;

  leader.setAttribute('width', viewWidth());
  leader.setAttribute('height', window.innerHeight);
  leader.innerHTML = `<path d="M${fromX},${fromY} L${toX},${toY}"/>
    <circle cx="${toX}" cy="${toY}" r="3"/>`;
  leader.style.display = '';
}

// The editor's or the chart's own place for its note, over the page: the note
// the frame keeps at its upper edge (the blue line over the editor, the line
// over the plot), which covers no point, figure or button.
function ownSpot(group) {
  const visible = el => el && !el.hidden && el.getClientRects().length && el.getBoundingClientRect().width > 0;
  if (group === 'editor') {
    const hint = document.querySelector('.tv-editor .tv-hint');
    if (visible(hint)) return hint.getBoundingClientRect();
    const box = document.getElementById('vertical-sliders-container');
    return visible(box) ? box.getBoundingClientRect() : null;
  }
  const own = document.getElementById('chart-note');
  if (visible(own)) return own.getBoundingClientRect();
  const head = document.querySelector('.chart-head');
  return visible(head) ? head.getBoundingClientRect() : null;
}

// The top of what a fixed note is about: the editor's frame, or the chart.
function groupTop(group) {
  const el = group === 'editor' ? document.querySelector('.tv-editor')
    : document.querySelector('.chart-container');
  return el ? el.getBoundingClientRect().top : null;
}

// The room right of the frame for a note, or 0.
function marginRoom() {
  const frameEl = document.querySelector('.hv-main');
  if (!frameEl || narrow()) return 0;
  const right = frameEl.getBoundingClientRect().right;
  const room = viewWidth() - right - MARGIN_GAP - MARGIN_EDGE;
  return room >= MARGIN_MIN ? { left: right + MARGIN_GAP, width: Math.min(MARGIN_MAX, room) } : 0;
}

// The note over the frame's own note, in a type small enough that it covers
// no more than that note: under it there are buttons.
const FIT_SIZES = [11, 10.5, 10, 9.5];
function fitOver(spot, width) {
  note.style.width = `${width}px`;
  // All of the frame's own note covered, not a line of it showing under this one
  note.style.minHeight = `${Math.round(spot.height)}px`;
  note.style.padding = '4px 8px';
  for (const size of FIT_SIZES) {
    note.style.fontSize = `${size}px`;
    if (note.offsetHeight <= spot.height + 1) break;
  }
  return note.offsetHeight;
}
function unfit() {
  note.style.minHeight = '';
  note.style.padding = '';
  note.style.fontSize = '';
}

function placeFixed(group) {
  leader.style.display = 'none';
  const room = marginRoom();
  if (room) {
    note.classList.add('demo-margin');
    note.classList.remove('demo-fixed');
    unfit();
    note.style.width = `${room.width}px`;
    const height = note.offsetHeight;
    const top = groupTop(group);
    note.style.left = `${room.left}px`;
    note.style.top = `${Math.min(window.innerHeight - height - 8, Math.max(8, top ?? 8))}px`;
    return;
  }
  const spot = ownSpot(group);
  if (!spot) { conceal(); return; }
  note.classList.add('demo-fixed');
  note.classList.remove('demo-margin');
  const width = Math.min(spot.width, viewWidth() - 16);
  const height = fitOver(spot, width);
  note.style.left = `${Math.max(8, Math.min(viewWidth() - width - 8, spot.left))}px`;
  note.style.top = `${Math.min(window.innerHeight - height - 8, Math.max(8, spot.top))}px`;
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(place);
}

// While a note or a step is up, any change to the page may have taken its
// element away or moved it, without the pointer moving.
let watcher = null;

function watch(running) {
  if (running && !watcher && typeof MutationObserver === 'function') {
    // Its own drawing is not a change to the page: redrawing the leader on
    // every change it caused would never stop.
    const own = node => (note && note.contains(node)) || (leader && leader.contains(node))
      || (shield && shield.contains(node));
    watcher = new MutationObserver(records => {
      if (records.every(record => own(record.target))) return;
      schedule();
      placeStep();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  } else if (!running && watcher) {
    watcher.disconnect();
    watcher = null;
  }
}

// What a sticky header holds over the page: an element scrolled under it is
// out of sight as much as one scrolled off the screen.
function coveredAbove(target) {
  // Only what scrolls under it: the board and the title row are the sticky
  // part of the plan, the section bar the sticky part of the Data tab.
  const sticky = (target.closest('#plan-sheets') && document.querySelector('#plan .plan-sticky'))
    || (target.closest('#data-page') && !target.closest('.dp-nav')
      && document.querySelector('#data-page .dp-nav'));
  return sticky ? sticky.getBoundingClientRect().bottom : 0;
}

// Whether a box on the screen lies over a control other than the element the
// note is about (or one inside it): a button, a field, a link or a tab, and
// the year and the figures of the cards.
const CONTROLS = 'button, input, select, textarea, a[href], [role="tab"], .hv-year-chip, .hv-card-value';

// The chart's years under its plot, which a note about something else must
// not hide either: the group tabs' notes would otherwise lie on them.
function yearLabels() {
  const dom = document.getElementById('returnChart');
  if (!dom) return null;
  const box = dom.getBoundingClientRect();
  if (!box.width) return null;
  let top = box.bottom - 28;
  try {
    const grid = window.echarts.getInstanceByDom(dom).getModel().getComponent('grid', 0)
      .coordinateSystem.getRect();
    if (grid && Number.isFinite(grid.y)) top = box.top + grid.y + grid.height;
  } catch (e) { /* the bottom strip of the chart, roughly */ }
  return { left: box.left, right: box.right, top, bottom: box.bottom };
}

function coversControl(rect, target) {
  const years = target.closest('#returnChart') ? null : yearLabels();
  if (years && years.left < rect.right && years.right > rect.left
      && years.top < rect.bottom && years.bottom > rect.top) return true;
  for (const control of document.querySelectorAll(CONTROLS)) {
    if (target.contains(control) || control.contains(target)) continue;
    if (control.closest('.demo-note, [hidden]')) continue;
    const r = control.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.left < rect.right && r.right > rect.left && r.top < rect.bottom && r.bottom > rect.top) return true;
  }
  return false;
}

// Whether any of the element is in sight: on the screen, below a sticky
// header, and inside every box that scrolls or clips it.
function inSight(target, box, point = null) {
  if (!box.width && !box.height) return false;
  if (box.bottom < coveredAbove(target) || box.top > window.innerHeight
      || box.right < 0 || box.left > viewWidth()) return false;
  for (let el = target.parentElement; el && el !== document.body; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
    const clip = el.getBoundingClientRect();
    if (box.bottom <= clip.top || box.top >= clip.bottom
        || box.right <= clip.left || box.left >= clip.right) return false;
  }
  return !underLayer(target, box, point);
}

// Whether a layer fixed over the page, such as a dialog the click just opened,
// lies over the element. Only such layers count: a sibling drawn over part of
// a shape, or the sticky block, is not one.
function fixedLayer(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (getComputedStyle(node).position === 'fixed') return node;
  }
  return null;
}

function underLayer(target, box, point) {
  const inBox = point && point.x >= box.left && point.x <= box.right
    && point.y >= box.top && point.y <= box.bottom;
  const x = Math.min(viewWidth() - 1, Math.max(0, inBox ? point.x : box.left + box.width / 2));
  const y = Math.min(window.innerHeight - 1, Math.max(0, inBox ? point.y : box.top + box.height / 2));
  const top = document.elementFromPoint(x, y);
  if (!top || target.contains(top) || top.contains(target)) return false;
  const layer = fixedLayer(top);
  return Boolean(layer && !layer.contains(target));
}

// Out of sight for now: the note goes, but stays ready for when the element is
// back, as after the scroll that follows a keyboard focus.
function conceal() {
  if (note) note.hidden = true;
  if (leader) leader.style.display = 'none';
}

function show(hit, x, y, source = 'pointer') {
  if (!on || walking()) return;
  if (FIXED[hit.id] && dismissed.has(FIXED[hit.id])) return;
  ensureLayers();
  clearTimeout(hideTimer);
  if (source === 'focus') { clearTimeout(showTimer); clearTimeout(passTimer); pendingHit = null; }
  active = { ...hit, x, y, source };
  note.innerHTML = esc(textOf(hit.id));
  note.hidden = false;
  note.classList.remove('demo-step');
  watch(true);
  // Placed at once, not on the next frame: a note is never seen where it is not.
  if (frame) { cancelAnimationFrame(frame); frame = null; }
  place();
  clearTimeout(readTimer);
  readTimer = setTimeout(expire, readingTime(textOf(hit.id)));
}

// Its reading time is over: the note goes, and stays away from that element
// until the pointer has left it, or for the editor and the chart until a new
// parameter or a new start.
function expire() {
  if (!active) return;
  const group = FIXED[active.id];
  if (group) dismissed.add(group); else expired = active.target;
  hide(true);
}

// The editor's note put away at once and for good, by a drag or a typed value.
function dismissEditor() {
  dismissed.add('editor');
  if (active && FIXED[active.id] === 'editor') hide(true);
  if (shield && FIXED[stepId] === 'editor') endStep();
}

function hide(now = false) {
  clearTimeout(showTimer);
  pendingHit = null;
  if (now) clearTimeout(passTimer);
  if (shield) return;          // a step on a phone goes with the tap that dismisses it
  const go = () => {
    clearTimeout(readTimer);
    active = null;
    watch(false);
    if (note) note.hidden = true;
    if (leader) leader.style.display = 'none';
  };
  if (now) go(); else { clearTimeout(hideTimer); hideTimer = setTimeout(go, 120); }
}

function onOver(event) {
  if (!on || narrow()) return;
  consider(hintAt(event.target, event.clientX, event.clientY), event);
}

function consider(hit, event) {
  if (!hit) {
    if (active && !document.contains(active.target)) hide(true);
    return;
  }
  if (FIXED[hit.id] && dismissed.has(FIXED[hit.id])) {
    if (active && FIXED[active.id] === FIXED[hit.id]) hide(true);
    return;
  }
  if (expired && expired === hit.target) return;
  clearTimeout(hideTimer);
  if (active && active.target === hit.target && active.id === hit.id) return;
  // The field the keyboard is in keeps its note while the mouse passes by, as
  // long as that note is in sight.
  if (active && active.source === 'focus' && note && !note.hidden
      && active.target.contains(document.activeElement)) {
    passedOver = hit;
    return;
  }
  passedOver = null;
  if (!active && pendingHit && pendingHit.target === hit.target && pendingHit.id === hit.id) return;
  clearTimeout(showTimer);
  pendingHit = hit;
  showTimer = setTimeout(() => { pendingHit = null; show(hit, event.clientX, event.clientY); },
    active ? 0 : 180);
}

function onOut(event) {
  if (expired && !(event.relatedTarget && expired.contains(event.relatedTarget))) expired = null;
  if (!active) {
    if (pendingHit && event.relatedTarget && pendingHit.target.contains(event.relatedTarget)) return;
    clearTimeout(showTimer);
    pendingHit = null;
    return;
  }
  // A note shown for keyboard focus stays with the focus, whatever the mouse does.
  if (active.source === 'focus') return;
  if (event.relatedTarget && active.target.contains(event.relatedTarget)) return;
  hide();
}

function onMove(event) {
  // A drag on the editor's curve puts its note away.
  if ((event.buttons & 1) && lastPress && lastPress.target instanceof Element
      && lastPress.target.closest('#vertical-sliders-container .curve-editor-chart')) {
    if (!dismissed.has('editor')) dismissEditor();
  }
  // Over the chart the pointer goes from the plot to a legend item and back
  // without leaving its canvas: which of them it is on is asked at every move.
  if (on && !narrow() && !(event.buttons & 1) && event.target instanceof Element
      && event.target.closest('#returnChart')) {
    const hit = hintAt(event.target, event.clientX, event.clientY);
    if (expired && isProxy(expired) && (!hit || hit.target !== expired)) expired = null;
    const now = pendingHit || active;
    if (!now || !hit || now.target !== hit.target || now.id !== hit.id) {
      if (hit) consider(hit, event);
      else if (pendingHit && isProxy(pendingHit.target)) { clearTimeout(showTimer); pendingHit = null; }
      // Off the legend item, the note on it goes, unless another takes its place.
      if (active && isProxy(active.target) && !pendingHit
          && !(hit && active.target === hit.target && active.id === hit.id)) hide();
    }
  }
  if (!active || narrow() || active.source === 'focus') return;
  active.x = event.clientX;
  active.y = event.clientY;
  schedule();
}

// Reached with the keyboard, the same note.
function onFocus(event) {
  if (!on || narrow()) return;
  const hit = hintAt(event.target);
  if (!hit || !event.target.matches(':focus-visible')) return;
  // A text field matches :focus-visible however it was focused; one focused
  // by a press, on it or on an edit button or label beside it, is the
  // pointer's, and keeps the pointer's note.
  if (lastPress && performance.now() - lastPress.at < 600) return;
  // After the browser has scrolled the field into view.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (document.activeElement === event.target || event.target.contains(document.activeElement)) {
      show(hit, undefined, undefined, 'focus');
    }
  }));
}

// ---------------------------------------------------------------------------
// On a phone: over the page, once, until the next tap.

let shield = null;
let stepTarget = null;
let pendingStep = null;
let stepId = null;           // the hint the step shows
let stepArm = null;          // the wait before a step answers a press at all
let stepClose = null;        // puts the step away at the next press on the page

let stepTimer = null;        // puts it away after its reading time

// The ring round the element and the note beside it, where the element is now:
// a soft keyboard or a scroll moves it after the tap.
function placeStep() {
  if (!shield) return;
  const ring = shield.firstChild;
  // Drawn again since the tap: no ring round what is not there, and the note
  // at the top of the screen.
  let gone = !stepTarget || !document.contains(stepTarget) || !stepTarget.getClientRects().length;
  if (!gone) {
    // A layer opened over it since: the hint stays, the ring goes. The shield
    // and the hint take no presses, so the test looks straight through them.
    gone = underLayer(stepTarget, stepTarget.getBoundingClientRect(), null);
  }
  ring.style.display = gone ? 'none' : '';
  const view0 = window.visualViewport || { height: window.innerHeight, offsetTop: 0 };
  const box = gone
    ? { left: 0, top: view0.offsetTop, width: 0, height: 0, bottom: view0.offsetTop }
    : stepTarget.getBoundingClientRect();
  Object.assign(ring.style, {
    left: `${box.left - 3}px`, top: `${box.top - 3}px`,
    width: `${box.width + 6}px`, height: `${box.height + 6}px`,
  });
  // Within what the screen shows, even where the page is wider than it.
  const view = window.visualViewport
    || { width: window.innerWidth, height: window.innerHeight, offsetLeft: 0, offsetTop: 0 };
  // The editor's and the chart's hint in their own place, over the note at
  // their upper edge, whatever was tapped in them.
  const spot = FIXED[stepId] && ownSpot(FIXED[stepId]);
  if (spot) {
    const width = Math.min(spot.width, view.width - 24);
    note.classList.add('demo-fixed');
    fitOver(spot, width);
    note.style.left = `${Math.max(view.offsetLeft + 12, Math.min(view.offsetLeft + view.width - width - 12, spot.left))}px`;
    const h = note.offsetHeight;
    note.style.top = `${Math.max(view.offsetTop + 12, Math.min(view.offsetTop + view.height - h - 12, spot.top))}px`;
    return;
  }
  note.classList.remove('demo-fixed');
  unfit();
  note.style.width = `${view.width - 24}px`;
  note.style.left = `${view.offsetLeft + 12}px`;
  const height = note.offsetHeight;
  // Below the element when it is in the top half of the screen, above it otherwise.
  // A year's value in the curve editor keeps its note below the row of values
  // and the years under them.
  const rowBox = !gone && stepTarget.matches('.curve-editor-num') && stepTarget.closest('.curve-editor-values');
  const below = Boolean(rowBox) || box.top + box.height / 2 < view.offsetTop + view.height / 2;
  const under = rowBox ? rowBox.getBoundingClientRect().bottom : box.bottom;
  const top = below ? Math.min(view.offsetTop + view.height - height - 12, under + 12)
    : Math.max(view.offsetTop + 12, box.top - height - 12);
  // Inside the screen also when the element itself has left it.
  note.style.top = `${Math.max(view.offsetTop + 12,
    Math.min(view.offsetTop + view.height - height - 12, top))}px`;
}

function step(hit) {
  ensureLayers();
  hide(true);
  clearTimeout(hideTimer);
  seen.add(hit.id);
  stepId = hit.id;
  stepTarget = hit.target;
  watch(true);
  note.innerHTML = esc(textOf(hit.id));
  note.classList.remove('demo-margin', 'demo-fixed');
  note.classList.add('demo-step');
  note.hidden = false;

  const layer = document.createElement('div');
  layer.className = 'demo-shield';
  const ring = document.createElement('div');
  ring.className = 'demo-ring';
  layer.appendChild(ring);
  document.body.appendChild(layer);
  shield = layer;
  placeStep();

  // For its first moment the hint is only shown: no press puts it away. A tap
  // already on its way was aimed at the page as it was, and the second half
  // of a double tap is not a reader putting the hint away. A press under way
  // when that moment is over is let finish first, click and all; not for
  // ever, in case its end never arrives.
  //
  // After that the next press puts it away, and goes on to do what it does:
  // the hint explains the page, it does not stand between the reader and a
  // control. Neither the hint nor the layer that dims the page takes presses
  // (demo.css). Without a press it goes after its reading time.
  const from = performance.now() + 400;
  const arm = () => {
    const now = performance.now();
    if ((pressDown || now - pressOver < 120) && now - from < 3000) {
      stepArm = setTimeout(arm, 60);
      return;
    }
    stepArm = null;
    stepClose = () => endStep(layer);
    document.addEventListener('pointerdown', stepClose, true);
  };
  clearTimeout(stepTimer);
  stepTimer = setTimeout(() => endStep(layer), readingTime(textOf(hit.id)));
  stepArm = setTimeout(arm, 400);
}

// Whether the explanations are on.
export function explanationsOn() {
  return on;
}

// The step put away: by the next press, or by demo mode being switched off.
function endStep(layer = shield) {
  if (layer) layer.remove();
  if (!layer || shield !== layer) return;
  clearTimeout(stepArm);
  stepArm = null;
  clearTimeout(stepTimer);
  stepTimer = null;
  if (stepClose) {
    document.removeEventListener('pointerdown', stepClose, true);
    stepClose = null;
  }
  stepId = null;
  shield = null;
  stepTarget = null;
  watch(false);
  if (note) {
    note.hidden = true;
    note.classList.remove('demo-step');
  }
}

// The element pressed, taken at pointerdown: a drag handle that captures the
// pointer gets the pointerup sent to its container instead.
let pressed = null;
let lastPress = null;        // { target, at }: a focus that follows a press is the mouse's
let pressDown = false;       // a press is under way
let pressOver = -1e9;        // when the last one ended
let yearTapAt = -1e9;        // when a tap on the chart last pinned a year

function onDown(event) {
  lastPress = { target: event.target, at: performance.now() };
  pressDown = true;
  // A second press soon after the first is a double tap or a double-click,
  // which the hint must not get in the way of.
  if (pendingStep) { clearTimeout(pendingStep); pendingStep = null; }
  pressed = on && narrow() ? hintAt(event.target, event.clientX, event.clientY) : null;
}

function onTap(event) {
  if (!on || !narrow() || shield || pendingStep || walking()) return;
  const hit = pressed || hintAt(event.target, event.clientX, event.clientY);
  pressed = null;
  if (!hit || seen.has(hit.id) || (FIXED[hit.id] && dismissed.has(FIXED[hit.id]))) return;
  const x = event.clientX;
  const y = event.clientY;
  // After the tap has done what it does: the hint explains it, it does not stop
  // it. By then the tap may have switched demo mode off, shown another step, or
  // drawn the element again, in which case the one now under the finger is it.
  pendingStep = setTimeout(() => {
    pendingStep = null;
    if (!on || shield || seen.has(hit.id) || (FIXED[hit.id] && dismissed.has(FIXED[hit.id]))) return;
    // A tap that pinned a year on the chart did what the chart's hint says:
    // no hint over it. A tap on the chart that pinned nothing still has one.
    if (hit.id === 'chartYear' && performance.now() - yearTapAt < 1500) return;
    if (document.contains(hit.target)) {
      // A dialog the tap opened over it: the hint can wait for another tap.
      // Under a layer the tap opened, such as the calculation window: the hint
      // over it, without a ring round what cannot be seen.
      if (underLayer(hit.target, hit.target.getBoundingClientRect(), { x, y })) {
        step({ id: hit.id, target: null });
        return;
      }
      step(hit);
      return;
    }
    const again = hintAt(document.elementFromPoint(x, y), x, y);
    step(again && again.id === hit.id ? again : { id: hit.id, target: null });
  }, 350);
}

// ---------------------------------------------------------------------------

// The switch says its state: "Uitleg: Aan" / "Explanations: On".
function renderToggle() {
  const button = document.getElementById('demo-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(on));
  const label = button.querySelector('.hv-demo-label');
  if (label) label.textContent = i18n.t(on ? 'Demo on' : 'Demo off');
}

function setOn(value) {
  on = value;
  try { localStorage.setItem(STORE, on ? '1' : '0'); } catch (e) { /* kept for this visit */ }
  // Turned on again, every note may show once more.
  dismissed.clear();
  seen.clear();
  expired = null;
  if (!on) {
    clearTimeout(readTimer);
    clearTimeout(pendingStep);
    pendingStep = null;
    pendingHit = null;
    endStep();
    hide(true);
  }
  renderToggle();
}

export function initDemo() {
  try { on = localStorage.getItem(STORE) !== '0'; } catch (e) { on = true; }
  renderToggle();
  const button = document.getElementById('demo-toggle');
  if (button) button.addEventListener('click', () => setOn(!on));

  document.addEventListener('pointerover', onOver);
  document.addEventListener('pointerout', onOut);
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('focusin', onFocus);
  document.addEventListener('focusout', event => {
    if (!active || active.source !== 'focus' || !active.target.contains(event.target)) return;
    // The focus has gone: from here the note is the pointer's, and goes with it.
    active.source = 'pointer';
    hide();
    // The element the pointer went to while the field had its note says its own.
    const waiting = passedOver;
    passedOver = null;
    if (waiting && on && !narrow()) {
      clearTimeout(passTimer);
      passTimer = setTimeout(() => {
        if (!on || narrow() || (active && active.source === 'focus')) return;
        if (document.contains(waiting.target) && waiting.target.matches(':hover')) show(waiting);
      }, 140);
    }
  });
  document.addEventListener('hvStateChanged', schedule);
  // Another parameter in the editor: its note may show again.
  document.addEventListener('change', event => {
    if (event.target && event.target.id === 'time-variant-param') {
      dismissed.delete('editor');
      seen.delete('curveDrag');
      seen.delete('curveNumber');
    }
  }, true);
  // A value typed in the editor puts its note away.
  document.addEventListener('input', event => {
    if (event.target instanceof Element && event.target.matches('.curve-editor-num')) dismissEditor();
  }, true);
  document.addEventListener('hvYearClick', () => { yearTapAt = performance.now(); });
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onTap);
  const pressEnd = () => { pressDown = false; pressOver = performance.now(); };
  window.addEventListener('pointerup', pressEnd, true);
  window.addEventListener('pointercancel', pressEnd, true);
  // A click while a hint is up may have opened a layer over its element.
  document.addEventListener('click', () => { if (shield) requestAnimationFrame(placeStep); });
  // Escape puts a phone's hint away and, like a tap on the hint, does only that.
  // One still to come does not come any more: Escape may have closed what it is
  // about.
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    clearTimeout(pendingStep);
    pendingStep = null;
    if (!shield) return;
    event.stopPropagation();
    endStep();
  }, true);
  window.addEventListener('scroll', () => { schedule(); placeStep(); }, { passive: true, capture: true });
  window.addEventListener('resize', () => {
    // A phone's hint does not stay over a window that is no longer narrow.
    if (shield && !narrow()) endStep();
    schedule();
    placeStep();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', placeStep);
    window.visualViewport.addEventListener('scroll', placeStep);
  }
  document.addEventListener('languageChanged', () => {
    renderToggle();
    if (active && note) { note.innerHTML = esc(textOf(active.id)); schedule(); }
    if (shield && stepId && note) { note.innerHTML = esc(textOf(stepId)); placeStep(); }
  });
}
