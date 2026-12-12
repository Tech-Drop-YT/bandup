// IELTS band maths. The model never computes overall_band; we do.

/** Snaps a model score to a legal criterion band: 1.0-9.0 in 0.5 steps. */
export function clampCriterion(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(9, Math.max(1, Math.round(n * 2) / 2));
}

/**
 * Official IELTS rounding of the mean of the four criteria:
 * below .25 rounds down, .25 to below .75 becomes .5, .75 and above goes to the next whole band.
 */
export function officialBand(scores: number[]): number {
  if (scores.length === 0) return 0;
  const avg = scores.reduce((sum, s) => sum + s, 0) / scores.length;
  // Guard against float noise such as 6.2499999.
  const rounded = Math.round(avg * 1000) / 1000;
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  if (frac < 0.25) return whole;
  if (frac < 0.75) return whole + 0.5;
  return whole + 1;
}
