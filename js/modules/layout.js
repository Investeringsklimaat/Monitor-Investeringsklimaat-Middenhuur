// layout.js - Whether the page is laid out as on a phone, and how the reader
// points: decided here, once, for every script, by the rules the stylesheets
// use.
//
//   phone layout   the window at most PHONE_MAX px wide: the stylesheets'
//                  @media (max-width: 700px), and (min-width: 701px) for the
//                  rest. Asked of the browser with the same media query, so a
//                  script and a stylesheet never disagree, whatever a
//                  scrollbar takes or a zoom does.
//   can hover      a pointer that can hover (a mouse); not a touch screen
//   coarse pointer a finger rather than a mouse
//   touch screen   no hover, or a coarse pointer: a hint that says "click"
//                  says "tap" there

export const PHONE_MAX = 700;
const PHONE_QUERY = `(max-width: ${PHONE_MAX}px)`;

function matches(query) {
  const win = typeof window === 'undefined' ? null : window;
  return Boolean(win && typeof win.matchMedia === 'function' && win.matchMedia(query).matches);
}

/** Whether the page is laid out as on a phone. */
export function phoneLayout() {
  return matches(PHONE_QUERY);
}

/** Whether the pointer can hover. */
export function canHover() {
  return !matches('(hover: none)');
}

/** Whether the pointer is a finger. */
export function coarsePointer() {
  return matches('(pointer: coarse)');
}

/** Whether the screen is touched rather than clicked. */
export function touchScreen() {
  return !canHover() || coarsePointer();
}
