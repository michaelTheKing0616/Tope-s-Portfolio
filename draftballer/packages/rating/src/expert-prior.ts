/** Football-judgement prior for pairwise review rows — not the untuned engine OVR. */
export function expertPriorScoreFromStats(input: {
  positionBucket: string;
  appearances?: number;
  starts?: number;
  goals?: number;
  ageAtSeasonStart?: number;
  recognitionCount?: number;
}): number {
  const apps = input.appearances ?? 0;
  const starts = input.starts ?? apps * 0.55;
  const goals = input.goals ?? 0;
  const gpg = apps > 0 ? goals / apps : 0;
  const pos = input.positionBucket.toUpperCase();
  let score = Math.log1p(apps) * 9 + starts * 0.35;
  if (pos === "ST" || pos === "W" || pos === "FWD") score += gpg * 55;
  else if (pos === "AM" || pos === "MID") score += gpg * 30;
  else if (pos === "GK" || pos === "GK") score += starts * 0.45;
  else if (pos === "CB" || pos === "DEF") score += starts * 0.25 + Math.min(gpg, 0.08) * 20;
  else score += gpg * 18;
  const age = input.ageAtSeasonStart;
  if (age != null && age >= 24 && age <= 31) score += 4;
  if (age != null && age < 21) score -= 2;
  score += (input.recognitionCount ?? 0) * 2.5;
  return Math.round(score * 1000) / 1000;
}