/**
 * Rank ladder (DEFICIENCIAS A2). The old ladder topped out at 25 000 XP, which
 * one perfect shift (~18 000 XP) nearly covered on its own. The thresholds now
 * follow the agreed pacing: the top rank costs about 150 shifts, with each
 * step dearer than the last. Pacing is measured in shifts at ~15 000 XP, a
 * mix of clean and messy shifts before the daily-streak multiplier.
 *
 *   rank                 XP          shifts (cumulative, approx.)
 *   Estudiante médico            0     0
 *   Interno de guardia      12 000     1
 *   Médico residente        75 000     5
 *   Especialista           225 000    15
 *   Jefe de enseñanza      600 000    40
 *   Subdirector médico   1 200 000    80
 *   Director médico      2 250 000   150
 */
export const XP_PER_SHIFT_ESTIMATE = 15_000;

export const RANK_THRESHOLDS = [
  { min: 0, label: 'ESTUDIANTE MÉDICO' },
  { min: 12_000, label: 'INTERNO DE GUARDIA' },
  { min: 75_000, label: 'MÉDICO RESIDENTE' },
  { min: 225_000, label: 'ESPECIALISTA' },
  { min: 600_000, label: 'JEFE DE ENSEÑANZA' },
  { min: 1_200_000, label: 'SUBDIRECTOR MÉDICO' },
  { min: 2_250_000, label: 'DIRECTOR MÉDICO' },
] as const;

export type Rank = (typeof RANK_THRESHOLDS)[number];

export function rankFor(xp: number): Rank {
  let rank: Rank = RANK_THRESHOLDS[0];
  for (const t of RANK_THRESHOLDS) if (xp >= t.min) rank = t;
  return rank;
}

export function nextRank(xp: number): Rank | null {
  return RANK_THRESHOLDS.find(t => t.min > xp) ?? null;
}

/**
 * Progress toward the next rank, 0-100, measured from the current rank's floor
 * (measuring from 0 left the bar nearly full right after every promotion).
 */
export function rankProgress(xp: number): number {
  const next = nextRank(xp);
  if (!next) return 100;
  const floor = rankFor(xp).min;
  return Math.max(0, Math.min(100, Math.round(((xp - floor) / (next.min - floor)) * 100)));
}

/** The rank reached by going from `before` to `after` XP, or null if none was crossed. */
export function rankUp(before: number, after: number): Rank | null {
  const from = rankFor(before);
  const to = rankFor(after);
  return to.min > from.min ? to : null;
}
