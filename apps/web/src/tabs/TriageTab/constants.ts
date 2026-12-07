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
