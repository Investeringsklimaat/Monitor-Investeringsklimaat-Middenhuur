// "Restore defaults" pressed while the Market group (and so the editor) is
// hidden: the reset clears the published values before it reads them again,
// and the editor may redraw in between. It must then fall back to its own
// values instead of failing, so the reset runs to its end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import './helpers.mjs';
// The test page's stand-in for ECharts has no browser to name
globalThis.echarts.env ??= { browser: {} };
const { CurveEditor } = await import('../js/modules/curve-editor.js');

test('editor redraw is safe while the published values are cleared', () => {
  const cleared = { getOriginal: () => null, values: [3.1, 3.38] };
  assert.deepEqual(CurveEditor.prototype.original.call(cleared), [3.1, 3.38]);
  const odd = { getOriginal: () => ({}), values: [1] };
  assert.deepEqual(CurveEditor.prototype.original.call(odd), [1]);
});

test('the page hands the editor no values, not an error, after a reset', () => {
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  assert.match(main, /stateManager\.originalParamData \? stateManager\.originalParamData\.values : null/);
  assert.doesNotMatch(main, /\(\) => stateManager\.originalParamData\.values,/);
});
