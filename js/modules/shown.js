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

// A value rounded to two decimals, half away from zero, as toLocaleString
// writes it; null where there is none.
export function round2(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return null;
  const v = Number(value);
  const r = Math.sign(v) * Math.round(Math.abs(v) * 100) / 100;
  return r === 0 ? 0 : r;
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
