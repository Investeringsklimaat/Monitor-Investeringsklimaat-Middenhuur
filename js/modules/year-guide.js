// year-guide.js - A thin line from the point held in the curve editor (pointer
// on it, its field focused, or dragged) straight up to the top of the chart's
// plot area, always the full height, with the year at the border between the
// two. It passes the IRR point of that year, which the chart lifts (liftYear in
// chart.js), and follows the editor point as it moves.
//
// With the explanations on or off alike. Only a picture over the page: it takes
// no pointer and changes no figure. On a touch screen it shows during a drag
// only; never on a phone, where the editor's points cannot be dragged. Its x is
// the chart's own for the year, which the editor's point has too (yearPositions
// in chart.js).

const ALIGNED = 2;   // px: further apart, the two years do not line up

export function initYearGuide({ editor, irrPointAt, yearPositions }) {
  const root = document.getElementById('hv-guide');
  const frame = root && root.parentElement;
  if (!root || !frame || !editor) return { hold() {} };
  const line = root.querySelector('.hv-guide-line');
  const label = root.querySelector('.hv-guide-year');
  const border = document.querySelector('.tv-editor');
  const touch = () => window.matchMedia && window.matchMedia('(hover: none)').matches;

  let year = null;
  let raf = 0;

  function hide() {
    root.hidden = true;
  }

  function draw() {
    raf = 0;
    if (year === null) { hide(); return; }
    const shown = !editor.phone && !(touch() && !editor.drag);
    const from = shown ? editor.pointAt(year) : null;
    // Only the x of the chart's point is read, where there is one: whether the
    // editor's year stands under the chart's. The line ends at the plot's top.
    const at = shown ? irrPointAt(year) : null;
    const plot = shown ? yearPositions() : null;
    const to = plot && Number.isFinite(plot.top) ? { y: plot.top } : null;
    if (!from || !to || (at && Math.abs(from.x - at.x) > ALIGNED) || from.y <= to.y) {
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
    // The editor point and the plot can move without the pointer moving, so
    // the guide is drawn again every frame while a year is held.
    raf = requestAnimationFrame(draw);
  }

  return {
    hold(next) {
      year = next === null || next === undefined ? null : next;
      if (year === null) {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        hide();
      } else if (!raf) {
        raf = requestAnimationFrame(draw);
      }
    },
  };
}
