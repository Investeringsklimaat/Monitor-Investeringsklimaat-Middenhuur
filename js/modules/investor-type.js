// investor-type.js - The investor-type buttons: which type is active, the
// settings each type brings with it, and the line under the buttons: the
// type's settings in brief, or on the average's tab what the average is.
//
// Moved out of main.js as it was; the page hands over what it shares with
// initInvestorType().

import { setTypeSettings } from './api.js';
import * as D from './dataset.js';
import * as inputs from './inputs.js';
import i18n, { INPUTS_TEXT } from '../i18n.js';
import { formatNumber } from './utils.js';

let controls = null;
let stateManager = null;
let updateIRRData = null;
let updateRequiredReturnData = null;
let updateSensitivity = async () => {};
let applyTypeView = () => {};

// The page's control references, its state manager, the recalculations a click
// on a type starts (the chart, the norm and the sensitivity readout), and what
// the page puts in or out of view for the type chosen (the average has no loan
// share, spread or period of its own).
export function initInvestorType(page) {
  ({ controls, stateManager, updateIRRData, updateRequiredReturnData } = page);
  if (page.updateSensitivity) updateSensitivity = page.updateSensitivity;
  if (page.applyTypeView) applyTypeView = page.applyTypeView;
  // The average is worked out from each type's settings as they stand.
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

// The type in force. The page opens on the average (OPENING_TYPE, which is not
// DEFAULT_INVESTOR_TYPE: that one is still the settings every type falls back
// on and the dashed reference), and one of the four tabs is always in force: clicking the one already open does nothing, so there
// is no state in which no type is chosen.
let activeInvestorType = D.OPENING_TYPE;

// Set while an investor-type click is still recalculating, so anything waiting
// on it can wait for the real thing instead of guessing a delay.
let pendingRecalculation = false;

// The active type and whether a click on a type is still recalculating, for the
// page, which reads them but leaves them to this module to set.
export function activeType() {
  return activeInvestorType;
}

export function recalculating() {
  return pendingRecalculation;
}

export function initializeInvestorPresets() {
  const buttons = document.querySelectorAll('.investor-preset-btn');
  buttons.forEach(button => {
    button.addEventListener('click', async () => {
      const type = button.getAttribute('data-preset');
      // A click on the type already in force changes nothing. It used to
      // deselect it, which recalculated the whole chart on the type-less
      // settings and taxes — the jump the reader saw on clicking a tab twice.
      if (!type || type === activeInvestorType) return;

      activeInvestorType = type;
      buttons.forEach(btn => btn.classList.toggle('active', btn === button));

      // The type's own settings come with it from the state, as the reader
      // left them or on its defaults.
      applyTypeView(type);
      updateTypeSummary();

      pendingRecalculation = true;
      try {
        await updateIRRData();
        await updateRequiredReturnData();
        // The readout above the editor is a return, so it is the type's own:
        // worked out again here, or it would keep the one before the switch
        // until another parameter tab was opened.
        await updateSensitivity();
      } finally {
        pendingRecalculation = false;
      }
    });
  });

  // The page is already rendered with the active type applied, so this only
  // has to catch the buttons and the line under them up — no recalculation.
  buttons.forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-preset') === activeInvestorType);
  });
  applyTypeView(activeInvestorType);
  updateTypeSummary();
}

// The line under the type buttons, one line high on all four tabs so nothing
// moves on a switch. On a type's tab: its loan share, mortgage spread and
// holding period as they stand, a link to where they are set (the Investor
// group under the chart). On the average's tab: what the average is.
export function updateTypeSummary() {
  const summary = document.getElementById('type-summary');
  const note = document.getElementById('average-note');
  const onAverage = activeInvestorType === D.AVERAGE_TYPE;
  if (note) note.hidden = !onAverage;
  if (!summary) return;
  summary.hidden = onAverage;
  if (onAverage) return;
  const lang = i18n.getCurrentLanguage() === 'en' ? 'en' : 'nl';
  const t = INPUTS_TEXT[lang];
  const own = inputs.typeValues(activeInvestorType);
  const pct = (v, d) => `${formatNumber(v * 100, d, lang)}%`;
  summary.textContent = [`LTV ${pct(own.ltv, 0)}`, `${t.spreadShort} ${pct(own.mortgage_spread, 2)}`,
    `${own.period} ${t.years}`].join(' · ');
  summary.title = t.summaryTitle;
}
