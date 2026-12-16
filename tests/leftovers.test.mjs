// The DCF panel and the settings panel under the type tabs are gone: their
// files, and every reference to them, to their elements, texts, hints and
// styles. Every input now sits once, in the frame under the chart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

function files(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) files(path, out);
    else if (/\.(js|css|html)$/.test(name)) out.push(path);
  }
  return out;
}

const sources = ['index.html', ...files('js'), ...files('css')];

test('the removed modules are gone', () => {
  for (const name of ['dcf-modal.js', 'investor-panel.js', 'sliders.js', 'parameters.js']) {
    assert.equal(existsSync(join(root, 'js/modules', name)), false, name);
  }
});

test('nothing refers to the removed panels', () => {
  const gone = [
    'dcf-modal', 'investor-panel', 'nc-panel', '.nc-', 'customize-dcf', 'hv-dcf', 'modal-',
    'close-modal', 'INVESTOR_PANEL_TEXT', 'ParameterSlider', 'dcfParams', 'DCFParams',
    'hintUp', 'investor-regime-readout', 'Quick DCF adjustment', 'Apply Changes',
    'showInvestorPanel', 'refreshInvestorPanel', 'investorSettingsEffects', 'getTaxRegime',
    'panelNumber', 'modalSlider', 'modalCapm', 'modalValue', 'hv-cards-hint', 'hv-card-link',
  ];
  for (const file of sources) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const word of gone) assert.ok(!text.includes(word), `${file} still has "${word}"`);
  }
});

test('the top of the page: type tabs, the settings line, the average note, the pin', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const id of ['type-summary', 'average-note', 'compare-types', 'chart-pin', 'inputs-frame']) {
    assert.ok(html.includes(`id="${id}"`), id);
  }
});
