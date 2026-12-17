// The stored language (js/i18n.js): the page opens in Dutch unless English was
// stored, whatever else storage holds, and when the browser refuses storage.
import test from 'node:test';
import assert from 'node:assert/strict';

import './helpers.mjs';

const { storedLanguage } = await import('../js/i18n.js');

const holding = value => ({ getItem: () => value, setItem() {} });

test('nl and en are taken as stored', () => {
  assert.equal(storedLanguage(holding('en')), 'en');
  assert.equal(storedLanguage(holding('nl')), 'nl');
});

test('nothing stored, or anything other than nl or en: Dutch', () => {
  for (const value of [null, '', 'de', 'EN', ' en', 'toString', '__proto__', 'constructor']) {
    assert.equal(storedLanguage(holding(value)), 'nl', JSON.stringify(value));
  }
});

test('storage that refuses to be read, or none at all: Dutch', () => {
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
  assert.equal(storedLanguage(blocked), 'nl');
  assert.equal(storedLanguage(undefined), 'nl');
});

test('with storage blocked the module loads, translates and switches language', async () => {
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('SecurityError'); } };
  try {
    const { default: i18n } = await import('../js/i18n.js?storage=blocked');
    assert.equal(i18n.getCurrentLanguage(), 'nl');
    assert.equal(i18n.t('Main analysis'), 'Monitor');
    i18n.setLanguage('en');
    assert.equal(i18n.getCurrentLanguage(), 'en');
  } finally {
    globalThis.localStorage = saved;
  }
});

test('a stored value that is not a language does not stop the page', async () => {
  const saved = globalThis.localStorage;
  globalThis.localStorage = holding('xx');
  try {
    const { default: i18n } = await import('../js/i18n.js?storage=other');
    assert.equal(i18n.getCurrentLanguage(), 'nl');
    assert.doesNotThrow(() => i18n.updateDOM());
  } finally {
    globalThis.localStorage = saved;
  }
});
