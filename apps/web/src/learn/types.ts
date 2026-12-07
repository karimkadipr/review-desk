import type { LearnItem, LearnItemKind, LearnRunResponse } from "@reviewdesk/shared";

export type LearnRunStatus = "idle" | "running" | "completed" | "failed";

export type LearnRunState = {
  status: LearnRunStatus;
  learnItems: LearnItem[];
  completedBatchCount: number;
  batchCount: number | undefined;
  isMerging: boolean;
  completedLearnRun: LearnRunResponse | undefined;
  errorMessage: string | undefined;
};

export type LearnItemGroup = {
  kind: LearnItemKind;
  learnItems: LearnItem[];
};
