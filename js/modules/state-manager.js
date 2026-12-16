// state-manager.js - Centralized state management

export class StateManager {
  constructor() {
    // IRR data
    this.irrData = [];
    this.yearsData = [];
    this.requiredReturnData = [];
    // The dotted reference: the default type at its defaults
    this.benchmarkIrrData = [];

    // Parameter data
    this.currentParam = '';
    this.currentParamData = {
      years: [],
      values: [],
      unit: '%'
    };
    this.originalParamData = {
      years: [],
      values: [],
      unit: '%'
    };

    // Parameter states
    this.parameterStates = {};

    // Other state
    this.isFirstUpdate = true;

    // Global state for maintaining IRR data across parameters
    this.globalIRRData = null;

  }

  // Get current IRR data
  getIRRData() {
    return this.irrData.length > 0 ? [...this.irrData] : null;
  }

  // Set IRR data
  setIRRData(irrData) {
    if (irrData && irrData.length > 0) {
      this.irrData = [...irrData];
      // Also update global IRR data
      this.globalIRRData = [...irrData];
      return true;
    }
    return false;
  }

  // Update IRR data from API response
  updateIRRData(data) {
    if (data.irr_values) {
      this.irrData = data.irr_values;
      // Also update global IRR data
      this.globalIRRData = [...data.irr_values];

      if (data.required_return_values) {
        this.requiredReturnData = data.required_return_values;
      }

      // Update years if provided
      if (data.years) {
        this.yearsData = data.years;
      }

      return true;
    }
    return false;
  }

  // Set current parameter
  setCurrentParameter(paramType) {
    const previousParam = this.currentParam;
    this.currentParam = paramType;

    return previousParam;
  }

  hasParameterState(paramType) {
    return !!this.parameterStates[paramType];
  }

  // Preserve IRR data (important when switching parameters)
  preserveIRRData(irrData) {
    this.globalIRRData = [...irrData];
    console.log("Preserved IRR data for parameter switching");
    return true;
  }

  // Save current parameter state
  saveCurrentParameterState() {
    // Nothing to save before the editor has read a parameter, or right after the
    // cache was cleared: there is no reference to compare against yet.
    if (!this.currentParam || !this.currentParamData || !this.originalParamData
        || !Array.isArray(this.originalParamData.values)
        || this.currentParamData.values.length === 0) {
      return false;
    }

    // Get current values
    const values = this.currentParamData.values;

    // Check if modified
    let isModified = false;
    for (let i = 0; i < this.originalParamData.values.length; i++) {
      if (Math.abs(values[i] - this.originalParamData.values[i]) > 0.0001) {
        isModified = true;
        break;
      }
    }

    // Create or update parameter state - ONLY store parameter values, not IRR data
    this.parameterStates[this.currentParam] = {
      years: [...this.currentParamData.years],
      values: [...values],
      unit: this.currentParamData.unit,
      modified: isModified,
      originalValues: [...this.originalParamData.values]
    };

    console.log(`Saved state for parameter ${this.currentParam}, modified: ${isModified}`);
    return true;
  }

  // Restore parameter state
  restoreParameterState(paramType) {
  const paramState = this.parameterStates[paramType];

  if (!paramState) {
    console.error(`No state found for parameter: ${paramType}`);
    return null;
  }

  // Restore parameter data
  this.currentParamData = {
    years: [...paramState.years],
    values: [...paramState.values],
    unit: paramState.unit
  };

  // Restore original data for reset comparison
  this.originalParamData = {
    years: [...paramState.years],
    values: [...paramState.originalValues],
    unit: paramState.unit
  };

  console.log(`Restored state for parameter ${paramType}`);
  return paramState;
}

  // Update current parameter values
  updateCurrentParameterValues(values) {
    this.currentParamData.values = [...values];

    // Update parameter state if it exists
    if (this.parameterStates[this.currentParam]) {
      this.parameterStates[this.currentParam].values = [...values];

      // Check if modified
      let isModified = false;
      for (let i = 0; i < this.originalParamData.values.length; i++) {
        if (Math.abs(values[i] - this.originalParamData.values[i]) > 0.0001) {
          isModified = true;
          break;
        }
      }

      this.parameterStates[this.currentParam].modified = isModified;
    }

    return true;
  }

  // Reset current parameter to original values
  resetCurrentParameter() {
    if (!this.currentParam) {
      console.error('No current parameter to reset');
      return false;
    }

    if (!this.parameterStates[this.currentParam]) {
      console.error(`No state found for parameter: ${this.currentParam}`);
      return false;
    }

    // Get original values
    const originalValues = this.parameterStates[this.currentParam].originalValues ||
                          this.originalParamData.values;

    // Update current parameter data
    this.currentParamData.values = [...originalValues];

    // Update parameter state
    this.parameterStates[this.currentParam].values = [...originalValues];
    this.parameterStates[this.currentParam].modified = false;


    return true;
  }

  // Process parameter data from API
  processParameterData(data) {
    const series = readSeries(data, this.yearsData);
    this.originalParamData = series.original;
    this.currentParamData = series.current;
    this.parameterStates[this.currentParam] = this.cachedState(series);
    return series.result;
  }

  // A parameter's entry in the cache, with the chart's numbers it was read with
  cachedState(series) {
    const state = series.state;
    if (this.globalIRRData) {
      state.irrData = [...this.globalIRRData];
      if (this.requiredReturnData.length > 0) {
        state.requiredReturnData = [...this.requiredReturnData];
      }
    }
    return state;
  }

  // Everything back to what a fresh reading gives (Restore defaults): the
  // chart's numbers (defaults: years, irr_values, required_return_values) and
  // the per-year series of the parameter in force (paramData, as
  // getParameterData gives it), with every other parameter's cache dropped so
  // that it is read again. All of it is worked out first and then put in
  // place in one step: nothing is set to null or emptied on the way, so
  // whatever runs during a reset (the editor redrawn after the chart is
  // rebuilt) finds either the old state whole or the new one whole.
  // Without paramData (the reading failed) the published series already held
  // stands in for it: the edits are gone from the calculation either way, so
  // the values in force go back to the published ones too, rather than an
  // edit staying on screen that the calculation no longer has. An empty list
  // of years or returns leaves the ones held, as a single update does.
  // Gives the series for the editor with the parameter it belongs to
  // ({ years, values, unit, param }), or null when there is none.
  resetTo(defaults, param, paramData) {
    const years = defaults.years && defaults.years.length ? defaults.years : this.yearsData;
    const irr = [...(defaults.irr_values || [])];
    const held = this.originalParamData;
    let name = param;
    let series = null;
    if (paramData) {
      series = readSeries(paramData, years);
    } else if (held && Array.isArray(held.values) && held.values.length) {
      name = this.currentParam;
      series = readSeries({ years: held.years, values: held.values, original: held.values,
        unit: held.unit }, years);
    }

    if (irr.length) {
      this.irrData = irr;
      this.globalIRRData = [...irr];
    }
    if (defaults.required_return_values) this.requiredReturnData = defaults.required_return_values;
    this.yearsData = years;
    this.isFirstUpdate = true;
    if (series) {
      this.currentParam = name;
      this.originalParamData = series.original;
      this.currentParamData = series.current;
      this.parameterStates = { [name]: this.cachedState(series) };
    } else {
      this.parameterStates = {};
    }
    return series ? { ...series.result, param: name } : null;
  }
}

// A parameter's per-year data as the page keeps it, over the chart's years
// where there are any: the published series (original), the values in force
// (current), its entry in the cache (state) and what the editor is given
// (result). New objects throughout, so nothing already held is changed.
function readSeries(data, chartYears) {
  let paramYears = [];
  let paramValues = [];

  // Create map of years to values
  const yearToValueMap = {};
  for (let i = 0; i < data.years.length; i++) {
    yearToValueMap[data.years[i]] = data.values[i];
  }

  // Use years from main chart or from data
  if (chartYears && chartYears.length > 0) {
    const sortedYears = [...chartYears].sort((a, b) => a - b);

    for (let year of sortedYears) {
      paramYears.push(year);
      paramValues.push(yearToValueMap[year] !== undefined ? yearToValueMap[year] : 0);
    }
  } else {
    paramYears = data.years;
    paramValues = data.values;
  }

  // The reference the editor measures an edit against is the stored series,
  // which the server sends as `original`. Using the current values would make
  // an edit carried over from an earlier visit its own baseline.
  const storedByYear = {};
  if (Array.isArray(data.original)) {
    (data.years || []).forEach((year, i) => { storedByYear[year] = data.original[i]; });
  }
  const storedValues = Array.isArray(data.original)
    ? paramYears.map((year, i) => (storedByYear[year] !== undefined ? storedByYear[year] : paramValues[i]))
    : [...paramValues];

  const unit = data.unit || '%';
  return {
    original: { years: paramYears, values: storedValues, unit },
    current: { years: [...paramYears], values: [...paramValues], unit },
    state: {
      years: [...paramYears],
      values: [...paramValues],
      unit,
      modified: false,
      originalValues: [...paramValues]
    },
    result: { years: paramYears, values: paramValues, unit },
  };
}
