// keyboard-room.js - A field with the keyboard kept in sight above it.
//
// A phone's on-screen keyboard covers the bottom of the page without the
// layout seeing it: window.visualViewport is the part still visible. While a
// field has the keyboard, it is scrolled into that part each time the part
// changes size (the keyboard coming up, the address bar). A field near the end
// of the page cannot be scrolled up that far, so room is added below the page
// for as long as the field has the keyboard.

// px kept between the field and the edge of the visible part
const MARGIN = 12;

let room = null;
let roomHeight = 0;

function setRoom(px) {
  roomHeight = Math.max(0, Math.ceil(px));
  if (!room) {
    if (!roomHeight) return;
    room = document.createElement('div');
    room.className = 'keyboard-room';
    room.setAttribute('aria-hidden', 'true');
    document.body.appendChild(room);
  }
  room.style.height = `${roomHeight}px`;
}

// How far the page must scroll down (up, if negative) for the field to lie in
// the visible part. Element boxes are in the layout viewport; the visible
// part starts offsetTop below its top.
function needed(field, view) {
  const r = field.getBoundingClientRect();
  const top = view.offsetTop + MARGIN;
  const bottom = view.offsetTop + view.height - MARGIN;
  if (r.bottom > bottom) return Math.min(r.bottom - bottom, r.top - top);
  if (r.top < top) return r.top - top;
  return 0;
}

// The field scrolled into the visible part. What the page could not scroll
// (it ended) is added as room below it, and scrolled again.
export function reveal(field, view = window.visualViewport) {
  if (!view || document.activeElement !== field) return;
  const dy = needed(field, view);
  if (Math.abs(dy) < 1) return;
  window.scrollBy(0, dy);
  const left = needed(field, view);
  if (left < 1) return;
  setRoom(roomHeight + left);
  window.scrollBy(0, left);
}

// Called when a field takes the keyboard: kept in sight until it is left,
// and the room let go then.
export function keepAboveKeyboard(field) {
  const view = window.visualViewport;
  if (!view) return;
  let frame = 0;
  const onResize = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => reveal(field));
  };
  const onBlur = () => {
    cancelAnimationFrame(frame);
    view.removeEventListener('resize', onResize);
    field.removeEventListener('blur', onBlur);
    setRoom(0);
  };
  view.addEventListener('resize', onResize);
  field.addEventListener('blur', onBlur);
  reveal(field);
}
