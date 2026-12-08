import { decisionsRunEventSchema, storedDecisionsResponseSchema, type DecisionsRunResponse } from "@reviewdesk/shared";
import { fetchFromApi } from "./fetchFromApi";
import { useBranchRun, type BranchRunWatch } from "./useBranchRun";

function describeSources(decisionsRunEvent: { sourceSummary: DecisionsRunResponse["sourceSummary"] }) {
  const { sourceSummary } = decisionsRunEvent;
  return [
    `${sourceSummary.commitCount} ${sourceSummary.commitCount === 1 ? "commit" : "commits"}`,
    sourceSummary.logEntryCount > 0 ? `${sourceSummary.logEntryCount} logged decisions` : "",
    sourceSummary.transcriptMessageCount > 0
      ? `${sourceSummary.transcriptMessageCount} messages from ${sourceSummary.transcriptSessionCount} Claude Code sessions`
      : "",
    `${sourceSummary.sentFileCount} diffs`,
  ]
    .filter(Boolean)
    .join(", ");
}

export function useDecisionsRun(branchRunWatch: BranchRunWatch) {
  return useBranchRun<DecisionsRunResponse, typeof decisionsRunEventSchema>({
    ...branchRunWatch,
    url: "/api/decisions",
    readStoredRun: async () => (await fetchFromApi("/api/decisions", storedDecisionsResponseSchema)).decisionsRun,
    eventSchema: decisionsRunEventSchema,
    readEvent: (decisionsRunEvent) => {
      if (decisionsRunEvent.type === "started") {
        return {
          type: "started",
          progressMessage: `Claude is reading ${describeSources(decisionsRunEvent)}, and the code where it needs to. This can take a few minutes.`,
        };
      }
      if (decisionsRunEvent.type === "completed") return { type: "completed", run: decisionsRunEvent.decisionsRun };
      return decisionsRunEvent;
    },
  });
}
