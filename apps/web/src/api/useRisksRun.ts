import { risksRunEventSchema, storedRisksResponseSchema, type RisksRunResponse } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";
import { useBranchRun, type BranchRunWatch } from "./useBranchRun";

// Red flags (the claims) and Impact come from the same run, so the two tabs share this state.
export function useRisksRun(branchRunWatch: BranchRunWatch) {
  return useBranchRun<RisksRunResponse, typeof risksRunEventSchema>({
    ...branchRunWatch,
    url: "/api/risks",
    readStoredRun: async () => (await fetchFromApi("/api/risks", storedRisksResponseSchema)).risksRun,
    eventSchema: risksRunEventSchema,
    readEvent: (risksRunEvent) => {
      if (risksRunEvent.type === "started") {
        const sessionNote = risksRunEvent.sessionMessageCount > 0 ? ` and ${risksRunEvent.sessionMessageCount} session messages` : "";
        return {
          type: "started",
          progressMessage: `Claude is checking ${risksRunEvent.changedFileCount} changed files${sessionNote}, and searching the codebase for what depends on them. This can take several minutes.`,
        };
      }
      if (risksRunEvent.type === "completed") return { type: "completed", run: risksRunEvent.risksRun };
      return risksRunEvent;
    },
  });
}
