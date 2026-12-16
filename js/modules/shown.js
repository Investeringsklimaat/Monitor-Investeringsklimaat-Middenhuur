// shown.js - Figures as the page shows them: two decimals.
//
// The page shows the IRR and the CAPM norm with two decimals. Where it shows
// their difference beside them (the third card, the slim bar, the chart's
// tooltip), the difference is the one of the two figures as shown, so a reader
// who subtracts them gets the same answer: 2.783 and 6.456 show as 2.78 and
// 6.46, and their difference as −3.68, not −3.67. Whether a year is above,
// below or at the norm is read from the same figures, so the badge, the "since"
// line and the periods behind the chart never contradict them.
//
// Display only: the calculation keeps every decimal.

// A value rounded to a number of decimals, half away from zero, the way the
// figure is written: 4.895 is 4.90, though the computer holds it as
// 4.894999…, which a plain Math.round would take down to 4.89. The value is
// first read to twelve significant digits, which drops that last-bit error and
// nothing a figure on the page shows. Null where there is none; never −0.
// Every figure the page writes goes through this one function (utils.js
// formatNumber, the cards, the chart's labels and hover figures, the Data tab).
export function roundTo(value, decimals) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return null;
  const v = Number(value);
  const scale = Math.pow(10, decimals);
  const scaled = Number((Math.abs(v) * scale).toPrecision(12));
  const r = Math.sign(v) * Math.round(scaled) / scale;
  return r === 0 ? 0 : r;
}

// Two decimals: the IRR, the norm and their difference as the page shows them.
export function round2(value) {
  return roundTo(value, 2);
}

// The difference of two figures as shown: round2(a) − round2(b), itself on two
// decimals (so no 0.0000001 is left of the subtraction); null where either is
// missing.
export function shownDiff(a, b) {
  const x = round2(a);
  const y = round2(b);
  if (x === null || y === null) return null;
  return round2(x - y);
}

// Where the IRR stands against the norm, as shown: 'above', 'below', 'equal'
// (both show the same figure), or null where either is missing.
export function shownStanding(irr, capm) {
  const d = shownDiff(irr, capm);
  if (d === null) return null;
  return d > 0 ? 'above' : d < 0 ? 'below' : 'equal';
}

// Whether two figures show differently on two decimals: the one test for the
// cards' grey change against the default and for the dashed reference line,
// which is drawn once the line in force shows a figure the reference does not.
export function shownDiffers(a, b) {
  const d = shownDiff(a, b);
  return d !== null && d !== 0;
}
