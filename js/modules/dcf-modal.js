// dcf-modal.js - The DCF panel: opening and closing it, applying its settings,
// and typing a value beside a slider.
//
// The panel is a draft. Its sliders, numbers and switches show the settings in
// force when it opens, and whatever the reader moves or types there stays a
// draft (modules/sliders.js) until "Apply Changes" puts all of it in force at
// once. Closing it any other way drops the draft: the chart is the one it was,
// and the panel opens again on the settings in force.
//
// While it is open the panel has the keyboard: Tab goes round its own controls
// and Escape closes it, after which the keyboard is back on the control that
// opened it: the DCF button, or the link under the first card (js/modules/cards.js).
//
// The page hands over what it shares with initDcfModal().

import { hintUp } from './demo.js';
import i18n from '../i18n.js';

let elements = null;
let controls = null;
let stateManager = null;
let updateIRRData = null;
let updateRequiredReturnData = async () => {};
let updateTaxRegimeReadout = null;
let updateSensitivity = () => {};
let resetDcf = null;

// The page's element and control references, its state manager, and the page
// functions the panel calls: the recalculation of the return and of the norm,
// the tax readout, the sensitivity readouts, and the panel's own settings back
// to the investor type's defaults.
export function initDcfModal(page) {
  ({ elements, controls, stateManager, updateIRRData, updateTaxRegimeReadout,
     resetDcf } = page);
  if (page.updateRequiredReturnData) updateRequiredReturnData = page.updateRequiredReturnData;
  if (page.updateSensitivity) updateSensitivity = page.updateSensitivity;
}

// Every slider the panel holds.
function panelSliders() {
  return [controls.ltvSlider, controls.mortgageSpreadSlider, controls.opcostSlider,
    controls.periodSlider, controls.rentSpreadSlider, controls.longtermInflationSlider,
    controls.betaSlider, controls.liqPremiumSlider].filter(Boolean);
}

const isOpen = () => elements.dcfModal.style.display === 'block';

// The press that opens or closes the panel puts something else under the mouse,
// the finger or the key, and the second half of a double press lands on that. For
// this long, in milliseconds, it does nothing there. While the panel opens this
// holds for every press on it (css/styles.css).
const MOMENT = 400;
let opening = null;

// The click that opened the panel, as the browser counts the clicks made in one
// place, for as long as the clicks go on counting from there.
let openingClicks = 0;

// The control of the panel the reader was last at. The panel itself has the
// keyboard on opening, after Enter in a field, after a press beside the controls
// and, in Safari, after a press on any but a text field. Tab goes on from here.
let lastControl = null;

// Whether the reader last used a key or the mouse. A control is marked as having
// the keyboard only after a key; where the focus is moved from here, Safari does
// not work that out by itself and is told.
let byKeyboard = false;

// What opened the panel, and has the keyboard again when it closes: the DCF
// button, or the link under the first card. Kept after closing, for the second
// half of a double press made with a key.
let opener = null;
const isOpener = target => target === elements.customizeDcfBtn || (opener && target === opener);

function openPanel(event, from = elements.customizeDcfBtn) {
  if (isOpen()) return;
  opener = from;
  openingClicks = event.detail;
  lastControl = null;
  showSwitchNotes();
  elements.dcfModal.style.display = 'block';
  elements.dcfModal.classList.add('opening');
  clearTimeout(opening);
  opening = setTimeout(() => {
    opening = null;
    elements.dcfModal.classList.remove('opening');
  }, MOMENT);
  elements.dcfModal.focus({ preventScroll: true });
}

function closePanel() {
  elements.dcfModal.style.display = 'none';
  // The cards are drawn again on a language switch: a link that has gone since
  // gives the keyboard to the button.
  const back = opener && opener.isConnected ? opener : elements.customizeDcfBtn;
  back.focus({ preventScroll: true, focusVisible: byKeyboard });
}

// The keyboard stays in the open panel: Tab goes round its controls, and focus
// that gets out by another road is brought back. Every step of Tab is made here,
// not only the one from the last control to the first: Safari's own passes over
// sliders and buttons, and would leave the page after the last text field.
function holdKeyboard() {
  document.addEventListener('keydown', event => {
    byKeyboard = true;
    if (!isOpen() || event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      discardDcfDraft();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const stops = [...elements.dcfModal.querySelectorAll('input:enabled, button:enabled')]
        .filter(control => control.getClientRects().length);
      const on = stops.indexOf(lastControl);
      const next = stops[event.shiftKey ? (on > 0 ? on : stops.length) - 1 : (on + 1) % stops.length];
      next.focus({ focusVisible: byKeyboard });
      // Safari does not bring a control into sight by itself
      next.scrollIntoView({ block: 'nearest' });
      if (next.type === 'text') next.select();
    } else {
      scrollPanel(event);
    }
  });
  document.addEventListener('focusin', event => {
    if (!isOpen() || event.target === elements.dcfModal) return;
    if (elements.dcfModal.contains(event.target)) lastControl = event.target;
    else elements.dcfModal.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', event => {
    byKeyboard = false;
    if (isOpen()) lastControl = event.target.closest('#dcf-modal input, #dcf-modal button') || lastControl;
  });
}

// The keys that scroll, with the keyboard on the panel itself or on a button
// under the part that scrolls: the browser would move the page behind the panel.
function scrollPanel(event) {
  const body = elements.dcfModal.querySelector('.modal-body');
  if (body.contains(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
  const page = body.clientHeight * 0.9;
  const by = {
    ArrowUp: -40, ArrowDown: 40, PageUp: -page, PageDown: page,
    Home: -body.scrollHeight, End: body.scrollHeight,
    ' ': event.target === elements.dcfModal && (event.shiftKey ? -page : page),
  }[event.key];
  if (!by) return;
  event.preventDefault();
  const from = body.scrollTop;
  body.scrollBy(0, by);
  // In a very low window the panel scrolls around that part as well
  if (body.scrollTop === from) body.parentElement.scrollBy(0, by);
}

// The second half of a double press that closes the panel lands on the page: on
// what was under the panel or, made with a key, on the panel's button, which has
// the keyboard again.
function passOverSecondPress() {
  let closing = null;
  elements.dcfModal.addEventListener('click', event => {
    if (!isOpen()) closing = event;
  });
  window.addEventListener('click', event => {
    if (!closing || event.timeStamp - closing.timeStamp > MOMENT) return;
    // A key's click counts no clicks (detail)
    const second = closing.detail
      ? event.detail && Math.hypot(event.clientX - closing.clientX, event.clientY - closing.clientY) < 30
      : !event.detail && isOpener(event.target);
    if (!second) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // Enter held down goes on pressing too.
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.repeat && isOpener(event.target)) event.preventDefault();
  });
}

// Close the panel without applying: every control back on the setting in force.
// Closed first, so that a number still being typed is taken as a draft, which it
// is as the keyboard leaves its field, before the drafts go.
function discardDcfDraft() {
  closePanel();
  panelSliders().forEach(slider => slider.revert());
  if (elements.useCpbExitCheckbox) {
    elements.useCpbExitCheckbox.checked = Boolean(stateManager.getDCFParams().useCpbExit);
  }
  if (elements.rfFollowsMortgage) {
    elements.rfFollowsMortgage.checked = stateManager.rfFollowsMortgage !== false;
  }
  showSwitchNotes();
}

// Under each of the two switches, what is used with it as it stands: with one
// off, the series or the value taken instead. The key is kept on the element,
// so a language switch keeps the right one.
function showSwitchNotes() {
  const note = (id, box, on, off) => {
    const element = document.getElementById(id);
    if (!element || !box) return;
    const key = box.checked ? on : off;
    element.setAttribute('data-i18n', key);
    element.textContent = i18n.t(key);
  };
  note('use-cpb-exit-note', elements.useCpbExitCheckbox, 'CPB growth on', 'CPB growth off');
  note('rf-follows-note', elements.rfFollowsMortgage, 'Rf follows on', 'Rf follows off');
}

// Initialize modal functionality
export function initializeModal() {
  if (!elements.dcfModal || !elements.customizeDcfBtn) return;

  [elements.useCpbExitCheckbox, elements.rfFollowsMortgage].forEach(box => {
    if (box) box.addEventListener('change', showSwitchNotes);
  });
  showSwitchNotes();

  // Open modal
  elements.customizeDcfBtn.addEventListener('click', event => openPanel(event));
  // The link under the first card, on every type's tab (drawn again with the cards)
  document.addEventListener('click', event => {
    const link = event.target.closest && event.target.closest('.hv-dcf-link');
    if (link) openPanel(event, link);
  });
  holdKeyboard();

  // Close modal: the cross, "Close", Escape, and a click outside the panel all
  // drop what was not applied.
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
      showSwitchNotes();
    });
  }

  // Apply changes button: the whole draft goes in force together.
  if (elements.applyDcfChanges) {
    elements.applyDcfChanges.addEventListener('click', async () => {
      closePanel();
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
      // The sensitivities are about the return on these settings.
      updateSensitivity();
    });
  }
  
  // Close modal when clicking outside: a press that begins and ends on the
  // dimmed page around the panel. One that begins inside the panel and is let
  // go outside it, as when selecting a number's text, or the other way round,
  // is not a click outside, and neither is the tap that puts a phone hint away
  // (modules/demo.js), which on the dimmed page does only that. Any of them
  // would drop a draft the reader did not mean to drop.
  //
  // The click is listened for on the dimmed page itself: on a touch screen
  // Safari makes no click of a tap on an element that does not ask for one.
  let pressedOutside = false;
  window.addEventListener('pointerdown', (event) => {
    pressedOutside = event.target === elements.dcfModal && !opening && !hintUp();
  }, true);
  window.addEventListener('pointerup', (event) => {
    if (event.target !== elements.dcfModal) pressedOutside = false;
  }, true);
  // A slow double-click on the panel's button can end after the panel has come
  // into view; its second click still counts as the second of the two (detail).
  elements.dcfModal.addEventListener('click', (event) => {
    openingClicks = openingClicks && event.detail === openingClicks + 1 ? event.detail : 0;
    if (event.target === elements.dcfModal && pressedOutside && !openingClicks) discardDcfDraft();
    pressedOutside = false;
  });
  // Nor does it select the word it lands on, or the one nearest to it.
  elements.dcfModal.addEventListener('mousedown', (event) => {
    if (opening || event.target === elements.dcfModal) event.preventDefault();
  });
  passOverSecondPress();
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

    // Handle Enter key: out of the field, which takes the number, and no
    // further than the panel
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        elements.dcfModal.focus({ preventScroll: true });
      }
    });
  });
}
