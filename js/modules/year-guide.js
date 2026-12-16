// year-guide.js - With the explanations on, a thin line from the point held in
// the curve editor (pointer on it, its field focused, or dragged) straight up to
// the top of the chart's plot area, always the full height, with the year at
// the border between the two. It passes the IRR point of that year, which the
// chart lifts (liftYear in chart.js), and follows the editor point as it moves.
//
// Only a picture over the page: it takes no pointer and changes no figure. On a
// touch screen it shows during a drag only, and only where the editor's years
// stand under the chart's.

const ALIGNED = 2;   // px: further apart, the two years do not line up

export function initYearGuide({ editor, irrPointAt, plotEdges, explanationsOn }) {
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
    const shown = explanationsOn() && !(touch() && !editor.drag);
    const from = shown ? editor.pointAt(year) : null;
    // Only the x of the chart's point is read, where there is one: whether the
    // editor's year stands under the chart's. The line ends at the plot's top.
    const at = shown ? irrPointAt(year) : null;
    const edges = shown ? plotEdges() : null;
    const to = edges && Number.isFinite(edges.top) ? { y: edges.top } : null;
    if (!from || !to || (at && Math.abs(from.x - at.x) > ALIGNED) || from.y <= to.y) {
      hide();
    } else {
      const box = frame.getBoundingClientRect();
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
