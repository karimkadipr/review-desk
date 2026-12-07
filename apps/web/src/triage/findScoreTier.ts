import type { ScoreTier } from "./types";

export function findScoreTier(score: number | null): ScoreTier {
  if (score === null) return "unscored";
  if (score >= 8) return "must-read";
  if (score >= 5) return "skim";
  return "skip";
}
