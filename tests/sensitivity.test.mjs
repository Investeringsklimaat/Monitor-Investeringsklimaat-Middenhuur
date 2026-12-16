// Sensitivity in percentage points, and the units the readouts show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settingsFor, near } from './helpers.mjs';

const sensitivity = await import('../js/modules/sensitivity.js');
const { editorSensitivity, settingSensitivity, sensitivityText, EDITOR_STEPS } = sensitivity;

const mortgage = type => editorSensitivity('mortgage_rate', 2026, settingsFor(type), type);

test('2026 mortgage rate +1.00 percentage point, per type', () => {
  near(assert, mortgage('institutional'), -0.49, 0.005, 'institutional');
  near(assert, mortgage('private'), -1.51, 0.005, 'private');
  near(assert, mortgage('foreign'), -0.36, 0.005, 'corporate');
  near(assert, mortgage('average'), -0.79, 0.005, 'average');
  near(assert, mortgage('average'),
    (mortgage('institutional') + mortgage('private') + mortgage('foreign')) / 3, 1e-9,
    'the average is the mean of the three');
});

test('the other inputs give a number with the expected sign', () => {
  const s = settingsFor('institutional');
  for (const param of ['cpb_inflation', 'transfer_tax', 'monthly_rent', 'property_price']) {
    assert.ok(Number.isFinite(editorSensitivity(param, 2026, s, 'institutional')), param);
  }
  assert.ok(editorSensitivity('monthly_rent', 2026, s, 'institutional') > 0, 'rent up, return up');
  assert.ok(editorSensitivity('transfer_tax', 2026, s, 'institutional') < 0, 'tax up, return down');
  for (const setting of ['ltv', 'opCost', 'period']) {
    assert.ok(Number.isFinite(settingSensitivity(setting, 2026, settingsFor('private'), 'private')), setting);
  }
  assert.ok(settingSensitivity('opCost', 2026, settingsFor('private'), 'private') < 0, 'costs up, return down');
});

test('readouts name the year, the unit and the step, in NL and EN', () => {
  assert.equal(sensitivityText('mortgage_rate', { year: 2026, value: -0.786 }, 'nl'),
    'Gevoeligheid IRR 2026: <b>−0,79 %-punt</b> bij +1,00 %-punt hypotheekrente');
  assert.match(sensitivityText('mortgage_rate', { year: 2026, value: -0.786 }, 'en'),
    /^IRR sensitivity 2026: <b>−0\.79 pp<\/b> for \+1\.00 pp mortgage rate/);
  assert.equal(sensitivityText('monthly_rent', { year: 2026, value: 0.123 }, 'en'),
    'IRR sensitivity 2026: <b>+0.12 pp</b> for +1% monthly rent');
  assert.match(sensitivityText('property_price', { year: 2026, value: -0.2 }, 'nl'), /bij \+1% /);
  assert.match(sensitivityText('period', { year: 2026, value: 0.05 }, 'en'), /for \+1 year holding period/);
  assert.match(sensitivityText('ltv', { year: 2026, value: -0.1 }, 'nl'), /bij \+1 %-punt LTV/);
});

// The editor's readout line holds the sentence of every parameter (all but the
// one shown invisible), so it is as wide whichever parameter is shown and a
// switch of parameter moves nothing under it.
test('the readout line holds the sentence of every parameter, the shown one visible', () => {
  assert.equal(typeof sensitivity.sensitivityLine, 'function', 'sensitivityLine is exported');
  for (const language of ['nl', 'en']) {
    for (const shown of Object.keys(EDITOR_STEPS)) {
      const entry = { param: shown, year: 2026, value: -0.786 };
      const line = sensitivity.sensitivityLine(entry, language);
      assert.ok(line.startsWith(`<span class="sens-now">${sensitivityText(shown, entry, language)}</span>`),
        `${language} ${shown}: the shown sentence first`);
      for (const param of Object.keys(EDITOR_STEPS)) {
        const ghost = sensitivityText(param, { year: 2026, value: -88.88 }, language);
        assert.ok(line.includes(`<span class="sens-ghost" aria-hidden="true">${ghost}</span>`),
          `${language} ${shown}: holds ${param}`);
      }
      assert.equal(line.match(/<span class="sens-ghost"/g).length, Object.keys(EDITOR_STEPS).length);
    }
  }
  assert.equal(sensitivity.sensitivityLine(null, 'en'), '');
});
