// investor-type.js - The investor-type buttons: which type is active, the DCF
// settings each type brings with it, and the readout of its taxes.
//
// Moved out of main.js as it was; the page hands over what it shares with
// initInvestorType().

import { getTaxRegime, setTypeSettings } from './api.js';
import * as D from './dataset.js';
import { showInvestorPanel } from './investor-panel.js';
import i18n from '../i18n.js';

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
// differ by type (INVESTOR_DCF_SETTINGS in modules/dataset.js gives where each
// starts). Everything else stays where the user left it, and so do these three
// for each type: a type that is left keeps them, and has them again when the
// reader comes back to it.

// Per type, the three settings as they stood when the reader left it. A type
// with no entry is on its defaults. The type in force is not read from here:
// its settings are the ones the controls hold.
const heldSettings = {};

// The three settings the controls hold, which are the type in force's own.
function settingsInForce() {
  return {
    ltv: controls.ltvSlider.getValue() / 100,
    period: controls.periodSlider.getValue(),
    mortgage_spread: stateManager.getDCFParams().mortgageSpread,
  };
}

// A type's own three settings as they stand now (decimals, as the data gives
// the defaults).
export function typeSettings(type) {
  if (type && type === activeInvestorType && type !== D.AVERAGE_TYPE
      && controls && controls.ltvSlider && controls.periodSlider) {
    return settingsInForce();
  }
  return heldSettings[type] || investorDcfSettings(type);
}

// A type back on its defaults the next time it is opened; every type when none
// is named.
export function forgetTypeSettings(type = null) {
  if (type) {
    delete heldSettings[type];
    return;
  }
  Object.keys(heldSettings).forEach(key => { delete heldSettings[key]; });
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

      // The type being left keeps its own settings. The average has none.
      if (activeInvestorType !== D.AVERAGE_TYPE) {
        heldSettings[activeInvestorType] = settingsInForce();
      }

      activeInvestorType = type;
      buttons.forEach(btn => btn.classList.toggle('active', btn === button));

      // The type's own DCF settings come with it: as the reader left them, or
      // its defaults the first time.
      applyInvestorSettings(type, heldSettings[type]);
      applyTypeView(type);
      showInvestorPanel(activeInvestorType);

      pendingRecalculation = true;
      try {
        await updateIRRData();
        await updateRequiredReturnData();
        await updateTaxRegimeReadout();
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
  // has to catch the buttons and the readout up — no recalculation.
  buttons.forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-preset') === activeInvestorType);
  });
  applyTypeView(activeInvestorType);
  updateTaxRegimeReadout();
}

// Default DCF settings (decimals) for an investor type; the shared defaults for
// null or a type without its own entry.
function investorDcfSettings(type) {
  return D.investorDcfSettings(type);
}

// Set LTV, mortgage spread and period to the type's defaults.
export function applyInvestorDefaults(type) {
  applyInvestorSettings(type, investorDcfSettings(type));
}

// Set LTV, mortgage spread and period to the settings given, the type's
// defaults when none are. The spread is read from the state manager by every
// calculation, so it is set there as well as on the slider.
function applyInvestorSettings(type, own = null) {
  const settings = own || investorDcfSettings(type);
  if (!settings) return;

  const toPercent = value => Math.round(value * 10000) / 100;

  if (controls.ltvSlider) {
    controls.ltvSlider.setValue(toPercent(settings.ltv));
  }
  if (controls.periodSlider) {
    controls.periodSlider.setValue(settings.period);
  }
  if (controls.mortgageSpreadSlider) {
    controls.mortgageSpreadSlider.setValue(toPercent(settings.mortgage_spread));
  }

  const dcf = stateManager.getDCFParams();
  stateManager.setDCFParams(dcf.rentSpread, dcf.longtermInflation, settings.mortgage_spread, dcf.useCpbExit);
}

// One-line readout of the taxes in force for the active type. Box 3 is shown at
// the LTV currently set, since it is computed from that rather than stored.
export async function updateTaxRegimeReadout() {
  // Before the controls exist (i18n fires languageChanged at startup) the LTV is
  // unknown; initializeInvestorPresets() renders the readout once it is.
  if (!controls.ltvSlider) return;
  const ltv = controls.ltvSlider.getValue() / 100;
  // The average has no regime of its own; the readout carries its note instead.
  if (activeInvestorType === D.AVERAGE_TYPE) {
    renderAverageReadout();
    return;
  }
  const data = activeInvestorType ? await getTaxRegime(ltv, activeInvestorType) : null;
  renderTaxRegimeReadout(data, ltv);
}

// The average has no tax regime: the tax line is left out on its tab, and its
// note stands under the type tabs instead.
function showAverageNote(onAverage) {
  const readout = document.getElementById('investor-regime-readout');
  const note = document.getElementById('average-note');
  if (readout) readout.hidden = onAverage;
  if (note) note.hidden = !onAverage;
}

function renderAverageReadout() {
  showAverageNote(true);
}

function renderTaxRegimeReadout(data, ltv) {
  showAverageNote(false);
  const readout = document.getElementById('investor-regime-readout');
  if (!readout) return;

  if (!data || !data.taxes || data.taxes.length === 0) {
    readout.textContent = i18n.t('No investor type selected');
    readout.classList.remove('has-regime');
    return;
  }

  const labels = {
    transfer_tax: 'Transfer tax',
    corporate_tax: 'Corporate tax',
    vat: 'VAT',
    box3: 'Box 3'
  };

  const parts = data.taxes.map(tax => {
    const label = i18n.t(labels[tax.key] || tax.key);
    const rate = formatTaxRate(tax.rate);
    if (tax.key === 'box3') {
      return `${label} ${rate} (${i18n.t('at LTV')} ${Math.round(ltv * 100)}%)`;
    }
    return `${label} ${rate}`;
  });

  const year = data.reference_year ? ` — ${data.reference_year}` : '';
  readout.textContent = parts.join(' · ') + year;
  readout.classList.add('has-regime');
}

// Percentages without trailing zeros: 8% rather than 8.00%, 1.77% rather than 1.7712%.
function formatTaxRate(rate) {
  const pct = rate * 100;
  const rounded = Math.abs(pct - Math.round(pct)) < 0.005 ? pct.toFixed(0) : pct.toFixed(2).replace(/0+$/, '');
  // In the page's language: 1,77% in Dutch.
  return `${i18n.getCurrentLanguage() === 'nl' ? rounded.replace('.', ',') : rounded}%`;
}
