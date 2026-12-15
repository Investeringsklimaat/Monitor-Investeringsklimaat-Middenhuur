// dcf-modal.js - The DCF panel: opening and closing it, applying its settings,
// and typing a value beside a slider.
//
// The panel is a draft. Its sliders, numbers and switches show the settings in
// force when it opens, and whatever the reader moves or types there stays a
// draft (modules/sliders.js) until "Apply Changes" puts all of it in force at
// once. Closing it any other way drops the draft: the chart is the one it was,
// and the panel opens again on the settings in force.
//
// The page hands over what it shares with initDcfModal().

import { hintUp } from './demo.js';

let elements = null;
let controls = null;
let stateManager = null;
let updateIRRData = null;
let updateRequiredReturnData = async () => {};
let updateTaxRegimeReadout = null;
let updateSensitivity = async () => {};
let refreshData = async () => {};
let resetDcf = null;

// The page's element and control references, its state manager, and the page
// functions the panel calls: the recalculation of the return and of the norm,
// the tax readout, the sensitivity readout above the editor, the Data tab read
// again, and the panel's own settings back to the investor type's defaults.
export function initDcfModal(page) {
  ({ elements, controls, stateManager, updateIRRData, updateTaxRegimeReadout,
     resetDcf } = page);
  if (page.updateRequiredReturnData) updateRequiredReturnData = page.updateRequiredReturnData;
  if (page.updateSensitivity) updateSensitivity = page.updateSensitivity;
  if (page.refreshData) refreshData = page.refreshData;
}

// Every slider the panel holds.
function panelSliders() {
  return [controls.ltvSlider, controls.mortgageSpreadSlider, controls.opcostSlider,
    controls.periodSlider, controls.rentSpreadSlider, controls.longtermInflationSlider,
    controls.betaSlider, controls.liqPremiumSlider].filter(Boolean);
}

// Close the panel without applying: every control back on the setting in force.
function discardDcfDraft() {
  panelSliders().forEach(slider => slider.revert());
  if (elements.useCpbExitCheckbox) {
    elements.useCpbExitCheckbox.checked = Boolean(stateManager.getDCFParams().useCpbExit);
  }
  if (elements.rfFollowsMortgage) {
    elements.rfFollowsMortgage.checked = stateManager.rfFollowsMortgage !== false;
  }
  if (elements.dcfModal) {
    elements.dcfModal.style.display = 'none';
  }
}

// Initialize modal functionality
export function initializeModal() {
  // Open modal
  if (elements.customizeDcfBtn) {
    elements.customizeDcfBtn.addEventListener('click', () => {
      if (elements.dcfModal) {
        elements.dcfModal.style.display = 'block';
      }
    });
  }
  
  // Close modal: the cross, "Close", and a click outside the panel all drop
  // what was not applied.
  if (elements.closeModal) {
    elements.closeModal.addEventListener('click', discardDcfDraft);
  }
  
  if (elements.cancelDcfChanges) {
    elements.cancelDcfChanges.addEventListener('click', discardDcfDraft);
  }
  
  // The panel's settings back to the investor type's defaults. It touches
  // nothing else: the per-year edits stay as the reader left them, and the
  // page-wide reset beside the editor is still the one that clears those.
  if (elements.resetDcf) {
    elements.resetDcf.addEventListener('click', async () => {
      await resetDcf();
    });
  }

  // Apply changes button: the whole draft goes in force together.
  if (elements.applyDcfChanges) {
    elements.applyDcfChanges.addEventListener('click', async () => {
      if (elements.dcfModal) {
        elements.dcfModal.style.display = 'none';
      }
      panelSliders().forEach(slider => slider.commit());

      // Save DCF parameters to state manager
      const rentSpread = controls.rentSpreadSlider ? controls.rentSpreadSlider.getValue() / 100 : 0.01;
      const longtermInflation = controls.longtermInflationSlider ? controls.longtermInflationSlider.getValue() / 100 : 0.022;
      const mortgageSpread = controls.mortgageSpreadSlider ? controls.mortgageSpreadSlider.getValue() / 100 : 0.0153;
      const useCpbExit = elements.useCpbExitCheckbox ? elements.useCpbExitCheckbox.checked : false;
      stateManager.setDCFParams(rentSpread, longtermInflation, mortgageSpread, useCpbExit);
      stateManager.rfFollowsMortgage = elements.rfFollowsMortgage
        ? elements.rfFollowsMortgage.checked : true;
      
      // The return, then the norm: beta, the liquidity premium and the switch
      // under them are applied here like everything else in the panel.
      await updateIRRData();
      await updateRequiredReturnData();
      // Box 3 is quoted at the current LTV, so the readout follows the slider.
      await updateTaxRegimeReadout();
      // The readout above the editor is a return on these settings.
      await updateSensitivity();
      await refreshData();
    });
  }
  
  // Close modal when clicking outside: a press that begins and ends on the
  // dimmed page around the panel. One that begins inside the panel and is let
  // go outside it, as when selecting a number's text, or the other way round,
  // is not a click outside, and neither is the tap that puts a phone hint away
  // (modules/demo.js), which on the dimmed page does only that. Any of them
  // would drop a draft the reader did not mean to drop.
  let pressedOutside = false;
  window.addEventListener('pointerdown', (event) => {
    pressedOutside = event.target === elements.dcfModal && !hintUp();
  }, true);
  window.addEventListener('pointerup', (event) => {
    if (event.target !== elements.dcfModal) pressedOutside = false;
  }, true);
  window.addEventListener('click', (event) => {
    if (event.target === elements.dcfModal && pressedOutside) {
      discardDcfDraft();
    }
    pressedOutside = false;
  });
}

// Setup manual edit listeners for modal inputs
export function setupModalInputListeners() {
  const modalInputs = [
    { input: elements.ltvValue, slider: controls.ltvSlider, min: 0, max: 90 },
    { input: elements.opcostValue, slider: controls.opcostSlider, min: 10, max: 50 },
    { input: elements.periodValue, slider: controls.periodSlider, min: 5, max: 30 },
    { input: elements.rentSpreadValue, slider: controls.rentSpreadSlider, min: -2, max: 15 },
    { input: elements.longtermInflationValue, slider: controls.longtermInflationSlider, min: 0.5, max: 10 },
    { input: elements.mortgageSpreadValue, slider: controls.mortgageSpreadSlider, min: -1, max: 50 },
    { input: elements.betaValue, slider: controls.betaSlider, min: 0.3, max: 1.0 },
    { input: elements.liqPremiumValue, slider: controls.liqPremiumSlider, min: 0, max: 1 }
  ];

  modalInputs.forEach(({ input, slider, min, max }) => {
    if (!input || !slider) return;

    // Handle blur event
    input.addEventListener('blur', (e) => {
      const inputValue = parseFloat(e.target.value.replace(',', '.'));
      if (isNaN(inputValue)) {
        // Revert to where the slider stands
        slider.updateDisplay(slider.getDraft());
        return;
      }

      // Clamp to min/max
      const clampedValue = Math.max(min, Math.min(max, inputValue));
      
      // A typed number is a draft like a moved slider: in force on Apply.
      slider.setDraft(clampedValue);
    });

    // Handle Enter key
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.target.blur();
      }
    });
  });
}
