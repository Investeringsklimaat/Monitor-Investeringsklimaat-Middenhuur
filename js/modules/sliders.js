// sliders.js - A slider with its number beside it.
//
// A slider holds two values. The one in force is what the page calculates
// with: getValue() answers with it and setValue() sets it. The other is where
// the reader has moved the slider, or typed its number, without applying it
// yet: the draft, which is all that moving and typing change. commit() puts the
// draft in force; revert() puts the slider back on the value in force.
//
// The number is written the way the page's language writes one: a comma before
// the decimals in Dutch.

import i18n from '../i18n.js';
import { formatNumber } from './utils.js';

export class ParameterSlider {
  constructor(element, valueDisplay, unit, initialValue, onChange, options = {}) {
    this.element = element;
    this.valueDisplay = valueDisplay;
    this.unit = unit;
    this.onChange = onChange;
    this.options = {
      scaleFactor: 1,  // Default scale factor
      decimals: 2,     // Default decimal places
      ...options
    };

    // Set initial value
    this.setValue(initialValue);

    // Another language writes the number again, in its own way.
    document.addEventListener('languageChanged', () => this.updateDisplay(this.getDraft(), true));

    // Moving the slider drafts a value; nothing is in force until commit().
    this.element.addEventListener('input', () => {
      const value = this.getDraft();
      this.updateDisplay(value);

      if (this.onChange) {
        this.onChange(value);
      }
    });
  }

  // The value in force.
  getValue() {
    return this.value;
  }

  // Where the slider stands, applied or not.
  getDraft() {
    return parseFloat(this.element.value) / this.options.scaleFactor;
  }

  // Move the slider without putting the value in force. The number shown is
  // the one the slider took, which its range and step may have rounded.
  setDraft(value) {
    this.element.value = value * this.options.scaleFactor;
    this.updateDisplay(this.getDraft());
  }

  // Set the value in force, and the slider with it.
  setValue(value) {
    this.setDraft(value);
    this.value = this.getDraft();
  }

  // The draft becomes the value in force.
  commit() {
    this.value = this.getDraft();
    return this.value;
  }

  // The slider back on the value in force, dropping the draft.
  revert() {
    this.setDraft(this.value);
  }

updateDisplay(value, quiet = false) {
  if (this.valueDisplay) {
    // Format the display value with proper decimals, in the page's language
    const formattedValue = formatNumber(value, this.options.decimals, i18n.getCurrentLanguage());

    // Check if valueDisplay is an input element or a span/text element
    if (this.valueDisplay.tagName === 'INPUT') {
      // For input elements, set value property (no unit, unit is separate)
      this.valueDisplay.value = formattedValue;
    } else {
      // For span/text elements, set textContent (with unit)
      this.valueDisplay.textContent = formattedValue + this.unit;
    }

    if (quiet) return;
    this.valueDisplay.classList.add('value-changed');

    setTimeout(() => {
      this.valueDisplay.classList.remove('value-changed');
    }, 1500);
  }
}


}