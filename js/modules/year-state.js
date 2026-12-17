// year-state.js - Which year the page shows: the year focus.
//
// One year for the cards, the chart's marks and the editor's marked year,
// worked out from four sources, the first that has one winning:
//   1. a year held in the curve editor (a point being dragged, a field with
//      the keyboard), until the drag ends or the field is left;
//   2. the year the pointer is on in the chart, until it leaves the chart;
//   3. the year pinned with a click (a tap on a phone), until it is unpinned
//      with its × or with a second click on the same year;
//   4. the latest year.
//
// The page makes one (js/main.js) and hands it to whatever shows the year or
// sets it. No DOM here, so it can be tested on its own
// (tests/year-state.test.mjs).

export function createYearState(onChange = () => {}) {
  const listeners = new Set([onChange]);
  let years = [];
  let pinned = null;
  let hovered = null;
  let held = null;
  let last = undefined;

  const known = year => years.some(y => String(y) === String(year));
  const asYear = year => (year === null || year === undefined ? null
    : years.find(y => String(y) === String(year)) ?? null);

  function latest() {
    return years.length ? years[years.length - 1] : null;
  }

  function shown() {
    return held ?? hovered ?? pinned ?? latest();
  }

  function source() {
    if (held !== null) return 'editor';
    if (hovered !== null) return 'hover';
    if (pinned !== null) return 'pinned';
    return 'latest';
  }

  function emit() {
    const key = `${shown()}|${pinned}|${source()}`;
    if (key === last) return;
    last = key;
    const snap = snapshot();
    listeners.forEach(fn => fn(snap));
  }

  function snapshot() {
    return { year: shown(), pinned, source: source(), latest: latest() };
  }

  return {
    snapshot,
    shown,
    // fn(snapshot) runs on every change of the year shown, the year pinned or
    // where the year comes from. Returns a function that stops it.
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    pinned: () => pinned,
    latest,
    // The years the chart has. A held, pointed or pinned year the chart no
    // longer has is let go.
    setYears(list) {
      years = [...(list || [])];
      if (pinned !== null && !known(pinned)) pinned = null;
      if (hovered !== null && !known(hovered)) hovered = null;
      if (held !== null && !known(held)) held = null;
      emit();
    },
    hover(year) {
      hovered = asYear(year);
      emit();
    },
    leave() {
      hovered = null;
      emit();
    },
    // A click on a year: pins it, or unpins it when it is the one pinned.
    click(year) {
      const y = asYear(year);
      if (y === null) return;
      pinned = String(pinned) === String(y) ? null : y;
      emit();
    },
    pin(year) {
      pinned = asYear(year);
      emit();
    },
    unpin() {
      pinned = null;
      emit();
    },
    // The curve editor: a year held while dragged or focused, null on release.
    hold(year) {
      held = asYear(year);
      emit();
    },
    release() {
      held = null;
      emit();
    },
  };
}
