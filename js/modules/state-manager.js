// state-manager.js - The chart's figures as last drawn, and the per-year
// series of each parameter the editor has shown.

export class StateManager {
  constructor() {
    this.irrData = [];
    this.yearsData = [];
    this.requiredReturnData = [];
    // The dashed reference: the tab's own line at its defaults
    this.benchmarkIrrData = [];

    // The parameter the editor shows: its values in force and its published series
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

    // Each parameter's series as the editor last held it, by parameter
    this.parameterStates = {};
  }

  // The returns, and with them the norm and the years where given
  updateIRRData(data) {
    if (data.irr_values) {
      this.irrData = data.irr_values;
      if (data.required_return_values) {
        this.requiredReturnData = data.required_return_values;
      }
      if (data.years) {
        this.yearsData = data.years;
      }
      return true;
    }
    return false;
  }

  setCurrentParameter(paramType) {
    this.currentParam = paramType;
  }

  hasParameterState(paramType) {
    return !!this.parameterStates[paramType];
  }

  // The series of the parameter in force put in the cache, for when it is shown again
  saveCurrentParameterState() {
    // Nothing to save before the editor has read a parameter, or right after the
    // cache was cleared: there is no reference to compare against yet.
    if (!this.currentParam || !this.currentParamData || !this.originalParamData
        || !Array.isArray(this.originalParamData.values)
        || this.currentParamData.values.length === 0) {
      return false;
    }

    this.parameterStates[this.currentParam] = {
      years: [...this.currentParamData.years],
      values: [...this.currentParamData.values],
      unit: this.currentParamData.unit,
      originalValues: [...this.originalParamData.values]
    };
    return true;
  }

  // A parameter's series taken back from the cache
  restoreParameterState(paramType) {
    const paramState = this.parameterStates[paramType];
    if (!paramState) {
      console.error(`No state found for parameter: ${paramType}`);
      return null;
    }
    this.currentParamData = {
      years: [...paramState.years],
      values: [...paramState.values],
      unit: paramState.unit
    };
    this.originalParamData = {
      years: [...paramState.years],
      values: [...paramState.originalValues],
      unit: paramState.unit
    };
    return paramState;
  }

  updateCurrentParameterValues(values) {
    this.currentParamData.values = [...values];
    if (this.parameterStates[this.currentParam]) {
      this.parameterStates[this.currentParam].values = [...values];
    }
    return true;
  }

  // The parameter in force back on the reference values of its cache entry
  resetCurrentParameter() {
    if (!this.currentParam) {
      console.error('No current parameter to reset');
      return false;
    }

    if (!this.parameterStates[this.currentParam]) {
      console.error(`No state found for parameter: ${this.currentParam}`);
      return false;
    }

    const originalValues = this.parameterStates[this.currentParam].originalValues ||
                          this.originalParamData.values;
    this.currentParamData.values = [...originalValues];
    this.parameterStates[this.currentParam].values = [...originalValues];
    return true;
  }

  // A parameter's series as getParameterData gives it, taken in for the editor
  processParameterData(data) {
    const series = readSeries(data, this.yearsData);
    this.originalParamData = series.original;
    this.currentParamData = series.current;
    this.parameterStates[this.currentParam] = series.state;
    return series.result;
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

    if (irr.length) this.irrData = irr;
    if (defaults.required_return_values) this.requiredReturnData = defaults.required_return_values;
    this.yearsData = years;
    if (series) {
      this.currentParam = name;
      this.originalParamData = series.original;
      this.currentParamData = series.current;
      this.parameterStates = { [name]: series.state };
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

  const yearToValueMap = {};
  for (let i = 0; i < data.years.length; i++) {
    yearToValueMap[data.years[i]] = data.values[i];
  }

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

  // The reference the editor measures an edit against is the published series,
  // `original`. The values in force would make an edit carried over from an
  // earlier visit its own baseline.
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
      originalValues: [...paramValues]
    },
    result: { years: paramYears, values: paramValues, unit },
  };
}
