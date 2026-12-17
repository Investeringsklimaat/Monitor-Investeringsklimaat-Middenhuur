// investor-type.js - The type bar: the investor-type buttons, which choose
// the type in force (page-state.js 'type'), the settings each type brings
// with it, the line under the buttons (the type's settings in brief, which
// opens the Investor group, or on the average's tab what the average is), and
// "Compare investor types", which opens the Data tab on the year the page
// shows.

import { setTypeSettings } from './api.js';
import * as D from './dataset.js';
import * as inputs from './inputs.js';
import * as page from './page-state.js';
import { openGroup } from './input-groups.js';
import i18n, { INPUTS_TEXT } from '../i18n.js';
import { formatNumber } from './utils.js';

// The average is worked out from each type's settings as they stand.
export function initInvestorType() {
  setTypeSettings(typeSettings);
}

// Investor-type buttons select a TAX REGIME (data/taxes.json) together with that
// type's own LTV, mortgage spread and period — the only DCF settings that
// differ by type. Those are held per type in the one state (modules/inputs.js),
// so a type that is left keeps them and has them again when the reader comes
// back to it; everything else is shared.

// A type's own three settings as they stand now (decimals, as the data gives
// the defaults). The average has the defaults; its line is the mean of the
// three types, each on its own.
export function typeSettings(type) {
  return inputs.typeValues(type);
}

// The type in force, a page choice (page-state.js 'type'). The page opens on
// the average (OPENING_TYPE, which is not DEFAULT_INVESTOR_TYPE: that one is
// the settings every type falls back on). One of the four tabs is always in
// force: clicking the one already open changes nothing, so there is no state
// in which no type is chosen.
export function activeType() {
  return page.get('type');
}

/** The type bar; focus is the page's year focus (year-state.js). */
export function initializeInvestorPresets({ focus } = {}) {
  const buttons = document.querySelectorAll('.investor-preset-btn');
  const mark = () => buttons.forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-preset') === activeType());
  });
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      const type = button.getAttribute('data-preset');
      if (type) page.set('type', type);
    });
  });
  // The type's own settings come with it from the model inputs, as the
  // reader left them or on its defaults.
  page.onChange('type', () => { mark(); updateTypeSummary(); });
  // The line follows the type's own settings, in the page's language
  inputs.onChange(updateTypeSummary);
  document.addEventListener('languageChanged', updateTypeSummary);

  // The settings line opens the Investor group under the chart and brings it
  // into sight.
  const summary = document.getElementById('type-summary');
  if (summary) {
    summary.addEventListener('click', event => {
      event.preventDefault();
      openGroup('investor', { scroll: true });
    });
  }

  // "Compare investor types": the Data tab, comparing the types in the year
  // the page shows.
  const compare = document.getElementById('compare-types');
  if (compare) {
    compare.addEventListener('click', event => {
      event.preventDefault();
      const year = Number(focus ? focus.shown() : NaN);
      if (Number.isFinite(year)) page.set('dataYear', year);
      page.set('pageTab', 'data-sources');
      window.scrollTo(0, 0);
    });
  }

  mark();
  updateTypeSummary();
}

// The line under the type buttons, one line high on all four tabs so nothing
// moves on a switch. On a type's tab: its loan share, mortgage spread and
// holding period as they stand, a link to where they are set (the Investor
// group under the chart). On the average's tab: what the average is.
export function updateTypeSummary() {
  const summary = document.getElementById('type-summary');
  const note = document.getElementById('average-note');
  const type = activeType();
  const onAverage = type === D.AVERAGE_TYPE;
  if (note) note.hidden = !onAverage;
  if (!summary) return;
  summary.hidden = onAverage;
  if (onAverage) return;
  const lang = i18n.getCurrentLanguage() === 'en' ? 'en' : 'nl';
  const t = INPUTS_TEXT[lang];
  const own = inputs.typeValues(type);
  const pct = (v, d) => `${formatNumber(v * 100, d, lang)}%`;
  summary.textContent = [`LTV ${pct(own.ltv, 0)}`, `${t.spreadShort} ${pct(own.mortgage_spread, 2)}`,
    `${own.period} ${t.years}`].join(' · ');
  summary.title = t.summaryTitle;
}
