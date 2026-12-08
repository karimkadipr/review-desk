import type { TriageFilterId } from "./types";

type TriageFilter = {
  id: TriageFilterId;
  label: string;
};

export const TRIAGE_FILTERS: readonly TriageFilter[] = [
  { id: "all", label: "All" },
  { id: "must-read", label: "Must read (8+)" },
  { id: "skim", label: "Skim (5–7)" },
  { id: "skip", label: "Skip (1–4)" },
];

type ScoreRangePreset = { label: string; lowestScore: number; highestScore: number; className: string };

// The triage tiers as stage-at-once buttons. They stay neutral: the score colours belong to the file rows.
export const SCORE_RANGE_PRESETS: readonly ScoreRangePreset[] = [
  { label: "1–4", lowestScore: 1, highestScore: 4, className: "" },
  { label: "5–7", lowestScore: 5, highestScore: 7, className: "" },
  { label: "8–10", lowestScore: 8, highestScore: 10, className: "" },
];
