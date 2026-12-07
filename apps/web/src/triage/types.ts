import type { TriagedFile, TriageRunResponse } from "@reviewdesk/shared";

export type TriageRunStatus = "idle" | "running" | "completed" | "failed";

export type TriageRunState = {
  status: TriageRunStatus;
  triagedFiles: TriagedFile[];
  completedBatchCount: number;
  batchCount: number | undefined;
  completedTriageRun: TriageRunResponse | undefined;
  errorMessage: string | undefined;
};

export type ScoreTier = "must-read" | "skim" | "skip" | "unscored";
