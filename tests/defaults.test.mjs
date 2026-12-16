// The 2026 defaults are unchanged (compared to 3 decimals).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, settingsFor, near } from './helpers.mjs';

const { irrCurve } = await import('../js/modules/api.js');

const at2026 = type => {
  const { inputs, values } = irrCurve(settingsFor(type), type);
  return values[inputs.years.indexOf(2026)];
};

test('2026 IRR per type at the defaults', () => {
  near(assert, at2026('average'), 2.783, 0.0005, 'average');
  near(assert, at2026('institutional'), 4.248, 0.0005, 'institutional');
  near(assert, at2026('private'), 0.271, 0.0005, 'private');
  near(assert, at2026('foreign'), 3.831, 0.0005, 'corporate');
});

test('2026 CAPM norm', () => {
  near(assert, D.marketData()[2026].required_return, 6.456, 0.0005, 'CAPM');
});
