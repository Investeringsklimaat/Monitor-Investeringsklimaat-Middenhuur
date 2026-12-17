// A field with the keyboard kept in sight above it (js/modules/keyboard-room.js),
// on a stand-in page: 800 px high in a 1500 px document, the field 30 px high
// near its end, and a visual viewport that the keyboard shrinks by 340 px. The
// page scrolls no further than its end, so the field can only come into sight
// with room added below the page.
import test from 'node:test';
import assert from 'node:assert/strict';

import { FakeElement } from './helpers.mjs';

const { keepAboveKeyboard, reveal } = await import('../js/modules/keyboard-room.js');

const PAGE = 1500;
const INNER = 800;
const KEYBOARD = 340;

// One body for the whole file, as a page has: the room is added to it once.
const body = new FakeElement('body');
globalThis.document.body = body;

function page(fieldAt = 1440) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const roomHeight = () => body.children.reduce((h, c) => h + (parseFloat(c.style.height) || 0), 0);
  const listeners = {};
  const view = {
    offsetTop: 0,
    height: INNER,
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    removeEventListener: (type, fn) => { listeners[type] = (listeners[type] || []).filter(f => f !== fn); },
    fire: type => (listeners[type] || []).slice().forEach(fn => fn()),
    listeners,
  };
  const win = globalThis.window;
  win.visualViewport = view;
  win.innerHeight = INNER;
  win.scrollY = 0;
  win.scrollBy = (_, dy) => {
    const max = PAGE + roomHeight() - INNER;
    win.scrollY = Math.max(0, Math.min(max, win.scrollY + dy));
  };
  globalThis.requestAnimationFrame = fn => { fn(); return 1; };
  globalThis.cancelAnimationFrame = () => {};
  const field = new FakeElement('input');
  field.getBoundingClientRect = () => {
    const top = fieldAt - win.scrollY;
    return { top, bottom: top + 30, left: 0, right: 100, width: 100, height: 30 };
  };
  const inSight = () => {
    const r = field.getBoundingClientRect();
    return r.top >= view.offsetTop && r.bottom <= view.offsetTop + view.height;
  };
  return { field, view, win, roomHeight, inSight };
}

test('the keyboard coming up: the field is scrolled into sight above it, with room added', () => {
  const { field, view, roomHeight, inSight } = page();
  field.focus();
  keepAboveKeyboard(field);
  assert.equal(roomHeight(), 0, 'no room while nothing covers the field');
  view.height = INNER - KEYBOARD;
  view.fire('resize');
  assert.ok(inSight(), `field at ${JSON.stringify(field.getBoundingClientRect())}`);
  assert.ok(roomHeight() > 0, 'room was added below the page');
});

test('the field left: the room goes and the page no longer listens', () => {
  const { field, view, roomHeight } = page();
  field.focus();
  keepAboveKeyboard(field);
  view.height = INNER - KEYBOARD;
  view.fire('resize');
  field.blur();
  assert.equal(roomHeight(), 0);
  assert.equal((view.listeners.resize || []).length, 0);
});

test('a field already in sight is not moved', () => {
  const { field, view, win } = page(200);
  field.focus();
  keepAboveKeyboard(field);
  view.height = INNER - KEYBOARD;
  view.fire('resize');
  assert.equal(win.scrollY, 0);
});

test('a field without the keyboard is not moved', () => {
  const { field, view, win } = page();
  document.activeElement = null;
  view.height = INNER - KEYBOARD;
  reveal(field, view);
  assert.equal(win.scrollY, 0);
});

test('a visible part panned down (offsetTop) is read where it is', () => {
  const { field, view, inSight } = page();
  field.focus();
  view.height = INNER - KEYBOARD;
  view.offsetTop = 100;
  reveal(field, view);
  assert.ok(inSight(), `field at ${JSON.stringify(field.getBoundingClientRect())}`);
});
