// The results away from the defaults are the ones tests/fixtures/engine-cases.json
// holds, to the last bit: every edited case (returns per year for the three
// types and their average, the norm, the difference card, the readouts of the
// latest year), the Data tab and the spreadsheet of three of them, and irr()
// on a few cash flows whose answer is known.
//
// The results are worked out from the tree as it is now by the code that wrote
// the fixture (tests/fixtures/make-engine-cases.mjs), and each value is
// compared with Object.is: a change in a figure should be a decision, after
// which the fixture is written again on purpose.
//
// ENGINE_TREE=<directory> points the test at another copy of the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = process.env.ENGINE_TREE || fileURLToPath(new URL('../', import.meta.url));
const fixture = JSON.parse(await readFile(new URL('./fixtures/engine-cases.json', import.meta.url), 'utf8'));
// In a process of its own: 'node --test tests/' loads every test file into one
// process, and the modules this loads with its own browser stand-ins would
// otherwise share their state (the edits, the settings) with the other tests.
const now = JSON.parse(execFileSync(process.execPath,
  [fileURLToPath(new URL('./fixtures/make-engine-cases.mjs', import.meta.url)), root],
  { encoding: 'utf8', maxBuffer: 1 << 26 }));

// Every place where the two differ: a value that is not the same, a list of
// another length, a key one has and the other has not.
function differences(want, got, path = '', out = []) {
  const isObject = v => v !== null && typeof v === 'object';
  if (Array.isArray(want) || Array.isArray(got)) {
    if (!Array.isArray(want) || !Array.isArray(got)) out.push(`${path}: list expected`);
    else if (want.length !== got.length) out.push(`${path}: length ${got.length}, fixture ${want.length}`);
    else want.forEach((w, i) => differences(w, got[i], `${path}[${i}]`, out));
  } else if (isObject(want) || isObject(got)) {
    if (!isObject(want) || !isObject(got)) out.push(`${path}: object expected`);
    else {
      for (const key of new Set([...Object.keys(want), ...Object.keys(got)])) {
        if (!(key in got)) out.push(`${path}.${key}: missing now`);
        else if (!(key in want)) out.push(`${path}.${key}: not in the fixture`);
        else differences(want[key], got[key], `${path}.${key}`, out);
      }
    }
  } else if (!Object.is(want, got)) {
    out.push(`${path}: now ${JSON.stringify(got)}, fixture ${JSON.stringify(want)}`);
  }
  return out;
}

function check(want, got, section) {
  const found = differences(want, got, section);
  assert.ok(found.length === 0,
    `${found.length} difference(s) from the fixture, the first:\n  ${found.slice(0, 15).join('\n  ')}`);
}

test('the cases are the ones the fixture was written from',
  () => check(fixture.settings, now.settings, 'settings'));
test('the same result sections as the fixture',
  () => assert.deepEqual(Object.keys(now.results), Object.keys(fixture.results)));

for (const name of Object.keys(fixture.results.cases)) {
  test(`case ${name}: returns, norm, difference and readouts as frozen`,
    () => check(fixture.results.cases[name], now.results.cases?.[name], `cases.${name}`));
}

for (const name of Object.keys(fixture.results.data)) {
  test(`case ${name}: the Data tab and the spreadsheet as frozen`,
    () => check(fixture.results.data[name], now.results.data?.[name], `data.${name}`));
}

test('irr() on the known cash flows: the same doubles as frozen',
  () => check(fixture.results.irr, now.results.irr, 'irr'));

// The frozen answers are the hand-calculated ones, to rounding.
test('irr() on the known cash flows: the rate a hand calculation gives', () => {
  for (const [name, { hand, irr }] of Object.entries(fixture.results.irr)) {
    if (hand === 'NaN') { assert.equal(irr, 'NaN', name); continue; }
    assert.ok(Math.abs(irr - hand) <= 1e-12 * Math.max(1, Math.abs(hand)), `${name}: ${irr} vs ${hand}`);
  }
});
