import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { reviewBatchesRunEventSchema, storedReviewBatchesResponseSchema, type ReviewBatchesRunResponse } from "@reviewdesk/shared";
import { REVIEW_BATCHES_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";
import type { RunProgress } from "./useBranchRun";

export type ReviewBatchesState = {
  reviewBatchesRun: ReviewBatchesRunResponse | undefined;
  isLoading: boolean;
  running: (RunProgress & { fileCount: number | undefined }) | undefined;
  errorMessage: string | undefined;
  startReviewBatches: () => void;
};

// Files › Batches: the last batches made on the branch, read on load for free, and a new run when asked for. Lives in
// App, so a run carries on while another tab is open.
export function useReviewBatches(branchName: string | undefined): ReviewBatchesState {
  const queryClient = useQueryClient();
  const queryKey = [...REVIEW_BATCHES_QUERY_KEY, branchName ?? null];
  const storedQuery = useQuery({
    queryKey,
    queryFn: async () => (await fetchFromApi("/api/review-batches", storedReviewBatchesResponseSchema)).reviewBatchesRun,
    enabled: branchName !== undefined,
  });
  const [running, setRunning] = useState<ReviewBatchesState["running"]>();
  const [errorMessage, setErrorMessage] = useState<string>();

  function startReviewBatches() {
    if (running) return;
    setRunning({ startedAt: Date.now(), activityMessages: [], fileCount: undefined });
    setErrorMessage(undefined);
    let isSettled = false;

    function fail(failureMessage: string) {
      isSettled = true;
      setErrorMessage(failureMessage);
      setRunning(undefined);
    }

    void postAndReadServerSentEvents("/api/review-batches", (eventData) => {
      const runEvent = reviewBatchesRunEventSchema.parse(JSON.parse(eventData));
      if (runEvent.type === "started") setRunning((previous) => previous && { ...previous, fileCount: runEvent.fileCount });
      if (runEvent.type === "activity") {
        setRunning((previous) => previous && { ...previous, activityMessages: [...previous.activityMessages, runEvent.message] });
      }
      if (runEvent.type === "failed") fail(runEvent.message);
      if (runEvent.type === "completed") {
        isSettled = true;
        queryClient.setQueryData(queryKey, runEvent.reviewBatchesRun);
        setRunning(undefined);
      }
    })
      .then(() => {
        if (!isSettled) fail("The run stopped before it finished.");
      })
      .catch((runError: unknown) => fail(runError instanceof Error ? runError.message : String(runError)));
  }

  return {
    reviewBatchesRun: storedQuery.data ?? undefined,
    isLoading: storedQuery.isPending && branchName !== undefined,
    running,
    errorMessage,
    startReviewBatches,
  };
}
