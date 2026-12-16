// Every result of the calculation at the defaults is the one commit 530393d
// gave, to the last bit.
//
// tests/fixtures/engine-530393d.json holds the returns per year for the three
// investor types and their average, the CAPM norm with the bond switch off and
// on, the difference card, and every sensitivity readout, as 530393d worked
// them out (tests/fixtures/make-engine-fixture.mjs wrote it). This test works
// out the same results from the tree as it is now, with the same code, and
// compares each value with Object.is: no tolerance, because a change in the
// calculation should be a decision, and the fixture is then written again on
// purpose, not drift that a rounded comparison lets through.
//
// ENGINE_TREE=<directory> points the test at another copy of the site, which is
// how a changed copy or another commit's export is checked against the fixture
// without touching this tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = process.env.ENGINE_TREE || fileURLToPath(new URL('../', import.meta.url));
const fixture = JSON.parse(await readFile(new URL('./fixtures/engine-530393d.json', import.meta.url), 'utf8'));
// Worked out in a process of its own: 'node --test tests/' loads every test
// file into one process, and the modules this loads with its own browser
// stand-ins would otherwise share their state with the other tests.
const now = JSON.parse(execFileSync(process.execPath,
  [fileURLToPath(new URL('./fixtures/make-engine-fixture.mjs', import.meta.url)), root],
  { encoding: 'utf8', maxBuffer: 1 << 26 }));

// Every place where the two differ: a value that is not the same double, a
// list of another length, a key one has and the other has not.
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
    out.push(`${path}: now ${got}, fixture ${want}`);
  }
  return out;
}

function check(want, got, section) {
  const found = differences(want, got, section);
  assert.ok(found.length === 0,
    `${found.length} difference(s) from 530393d, the first:\n  ${found.slice(0, 15).join('\n  ')}`);
}

test('the defaults the results are worked out on are those of 530393d',
  () => check(fixture.settings, now.settings, 'settings'));
test('the same result sections as the fixture',
  () => assert.deepEqual(Object.keys(now.results), Object.keys(fixture.results)));
for (const section of Object.keys(fixture.results)) {
  test(`results.${section}: every value as 530393d gave it`,
    () => check(fixture.results[section], now.results[section], `results.${section}`));
}
