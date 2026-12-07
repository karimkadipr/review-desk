import type { ScoreTier } from "../../triage/types";

export type TriageFilterId = "all" | Exclude<ScoreTier, "unscored">;
