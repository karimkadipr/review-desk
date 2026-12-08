import { bigPictureRunEventSchema, storedBigPictureResponseSchema, type BigPictureRunResponse } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";
import { useBranchRun, type BranchRunWatch } from "./useBranchRun";

// Overview and Data flow come from the same run, so the two tabs share this state.
export function useBigPictureRun(branchRunWatch: BranchRunWatch) {
  return useBranchRun<BigPictureRunResponse, typeof bigPictureRunEventSchema>({
    ...branchRunWatch,
    url: "/api/big-picture",
    readStoredRun: async () => (await fetchFromApi("/api/big-picture", storedBigPictureResponseSchema)).bigPictureRun,
    eventSchema: bigPictureRunEventSchema,
    readEvent: (bigPictureRunEvent) => {
      if (bigPictureRunEvent.type === "started") {
        return {
          type: "started",
          progressMessage: `Claude is following ${bigPictureRunEvent.changedFileCount} changed files and ${bigPictureRunEvent.commitCount} commits through the codebase. This can take several minutes.`,
        };
      }
      if (bigPictureRunEvent.type === "completed") return { type: "completed", run: bigPictureRunEvent.bigPictureRun };
      return bigPictureRunEvent;
    },
  });
}
