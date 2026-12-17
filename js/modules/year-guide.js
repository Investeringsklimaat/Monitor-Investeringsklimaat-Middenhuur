// year-guide.js - A thin line from the point held in the curve editor (pointer
// on it, its field focused, or dragged) straight up to the top of the chart's
// plot area, always the full height, with the year at the border between the
// two. It passes the IRR point of that year, which the chart lifts (liftYear in
// chart.js), and follows the editor point as it moves.
//
// With the explanations on or off alike. Only a picture over the page: it takes
// no pointer and changes no figure. On a touch screen it shows during a drag
// only; never on a phone, where the editor's points cannot be dragged. Its x is
// the year's in the timeline frame (timeline-frame.js), where the chart draws
// the year and the editor its point; positions() gives the plot's top.
//
// Drawn when a year is taken or let go, when the page says the chart or the
// editor may have moved (redraw: the timeline frame's onLayout, js/main.js),
// and on every frame while a point is dragged, which moves under the pointer.
// A year held by a field with the keyboard costs nothing while nothing moves.

import { canHover } from './layout.js';

export function initYearGuide({ editor, positions }) {
  const root = document.getElementById('hv-guide');
  const frame = root && root.parentElement;
  if (!root || !frame || !editor) return { hold() {}, redraw() {} };
  const line = root.querySelector('.hv-guide-line');
  const label = root.querySelector('.hv-guide-year');
  const border = document.querySelector('.tv-editor');

  let year = null;
  let raf = 0;

  function schedule() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function hide() {
    root.hidden = true;
  }

  function draw() {
    raf = 0;
    if (year === null) { hide(); return; }
    const shown = !editor.phone && !(!canHover() && !editor.drag);
    const from = shown ? editor.pointAt(year) : null;
    // The line ends at the plot's top.
    const plot = shown ? positions() : null;
    const to = plot && Number.isFinite(plot.top) ? { y: plot.top } : null;
    if (!from || !to || from.y <= to.y) {
      hide();
    } else {
      // The guide is placed inside the frame's border, which is measured from
      // its outer edge: without the border's width the line would stand a
      // pixel and a half beside the year.
      const outer = frame.getBoundingClientRect();
      const box = { left: outer.left + frame.clientLeft, top: outer.top + frame.clientTop };
      const x = from.x - box.left;
      line.style.left = `${x}px`;
      line.style.top = `${to.y - box.top}px`;
      line.style.height = `${from.y - to.y}px`;
      label.textContent = year;
      label.style.left = `${x}px`;
      label.style.top = `${(border ? border.getBoundingClientRect().top : from.y) - box.top}px`;
      root.hidden = false;
    }
    // A dragged point moves with the pointer: drawn again next frame
    if (editor.drag) schedule();
  }

  return {
    hold(next) {
      year = next === null || next === undefined ? null : next;
      if (year === null) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        hide();
      } else {
        schedule();
      }
    },
    // The chart or the editor may have moved: drawn again while a year is held
    redraw() {
      if (year !== null) schedule();
    },
  };
}
