// The cards show the values the chart draws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { D, TYPES, settingsFor, drawn, near } from './helpers.mjs';

const { irrCurve } = await import('../js/modules/api.js');
const chart = await import('../js/modules/chart.js');
const cards = await import('../js/modules/cards.js');
const { createYearState } = await import('../js/modules/year-state.js');
const { shownDiff } = await import('../js/modules/shown.js');

// Draw a type's line and the norm as main.js does, then read the cards.
function drawType(type) {
  const { inputs, values } = irrCurve(settingsFor(type), type);
  const market = D.marketData();
  const capm = inputs.years.map(y => market[y]?.required_return ?? null);
  const typeLines = {};
  TYPES.forEach(t => { typeLines[t] = irrCurve(settingsFor(t), t).values; });
  drawn.length = 0;
  chart.initializeChart({ clientWidth: 1000, clientHeight: 500 }, inputs.years, values, capm);
  const focus = createYearState();
  focus.setYears(inputs.years);
  cards.initCards({ activeType: () => type, typeValues: () => typeLines,
    defaults: () => ({ irr: values, capm }), focus });
  return { years: inputs.years, typeLines };
}

// The data of a series as handed to ECharts, by id.
const seriesData = id => {
  for (let i = drawn.length - 1; i >= 0; i--) {
    const s = (drawn[i].series || []).find(x => x.id === id && Array.isArray(x.data));
    if (s) return s.data;
  }
  return null;
};

for (const type of ['average', ...TYPES]) {
  test(`cards equal the chart's series: ${type}`, () => {
    const { years, typeLines } = drawType(type);
    const irr = seriesData('irr');
    const capm = seriesData('capm');
    assert.ok(irr && capm, 'the chart drew both lines');
    for (const year of [2010, 2017, 2026]) {
      const i = years.indexOf(year);
      const f = cards.figuresFor(year);
      assert.equal(f.irr, irr[i], `IRR ${year}`);
      assert.equal(f.capm, capm[i], `CAPM ${year}`);
      assert.equal(f.diff, shownDiff(irr[i], capm[i]), `difference ${year}, of the figures as shown`);
      TYPES.forEach(t => assert.equal(f.types[t], t === type ? irr[i] : typeLines[t][i], `${t} ${year}`));
    }
  });
}

test('the cards open on 2026 with the default figures', () => {
  const { years } = drawType('average');
  const f = cards.figuresFor(years[years.length - 1]);
  assert.equal(f.year, 2026, 'the latest year, which the cards open on');
  near(assert, f.irr, 2.783, 0.0005, 'average');
  near(assert, f.capm, 6.456, 0.0005, 'CAPM');
  assert.equal(f.diff, -3.68, 'difference of the figures as shown: 2.78 − 6.46');
  near(assert, f.types.institutional, 4.248, 0.0005, 'institutional');
  near(assert, f.types.private, 0.271, 0.0005, 'private');
  near(assert, f.types.foreign, 3.831, 0.0005, 'corporate');
});

test('the fourth card scales its bars to the CAPM norm or the highest type', () => {
  // 2026: all three below the norm, so the track ends at the tick
  let b = cards.typeBars(6.46, [4.25, 0.27, 3.83]);
  assert.equal(b.tick, 100);
  near(assert, b.widths[0], 4.25 / 6.46 * 100, 1e-9, 'below the norm');
  // a year with a type above the norm: that bar fills the track, the tick sits inside
  b = cards.typeBars(5, [8, 4, -1]);
  assert.equal(b.widths[0], 100);
  assert.equal(b.tick, 5 / 8 * 100);
  assert.equal(b.widths[1], 50);
  assert.equal(b.widths[2], 0, 'a negative return leaves the track empty');
  // no norm: no tick
  b = cards.typeBars(null, [2, null, 1]);
  assert.equal(b.tick, null);
  assert.deepEqual(b.widths, [100, 0, 50]);
});
