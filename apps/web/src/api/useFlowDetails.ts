import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  flowDetailsRunEventSchema,
  storedFlowDetailsResponseSchema,
  type BigPictureRunResponse,
  type FlowDetailsRunResponse,
} from "@reviewdesk/shared";
import { FLOW_DETAILS_QUERY_KEY } from "./constants";
import { fetchFromApi } from "./fetchFromApi";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";
import type { RunProgress } from "./useBranchRun";

export type FlowDetailsRunning = RunProgress & { fileCount: number | undefined };

export type FlowDetailsState = {
  flowDetailsByFlowId: Readonly<Record<string, FlowDetailsRunResponse>>;
  isLoading: boolean;
  runningByFlowId: Readonly<Record<string, FlowDetailsRunning>>;
  errorMessageByFlowId: Readonly<Record<string, string>>;
  startFlowDetails: (flowId: string) => void;
};

// The detailed view of Data flow: details are made one flow at a time, only when asked for, and kept per flow. Lives
// in App, so a run carries on while another tab is open.
export function useFlowDetails(bigPictureRun: BigPictureRunResponse | undefined, changesFingerprint: string | undefined): FlowDetailsState {
  const queryClient = useQueryClient();
  // A new Data flow run, or a change to the files, can change which details apply and whether they are current.
  const queryKey = [...FLOW_DETAILS_QUERY_KEY, bigPictureRun?.generatedAt ?? null, changesFingerprint ?? null];
  const storedQuery = useQuery({
    queryKey,
    queryFn: async () => (await fetchFromApi("/api/big-picture/flow-details", storedFlowDetailsResponseSchema)).flowDetailsByFlowId,
    enabled: bigPictureRun !== undefined,
  });
  const [runningByFlowId, setRunningByFlowId] = useState<Record<string, FlowDetailsRunning>>({});
  const [errorMessageByFlowId, setErrorMessageByFlowId] = useState<Record<string, string>>({});

  function updateRunning(flowId: string, update: (running: FlowDetailsRunning) => FlowDetailsRunning | undefined) {
    setRunningByFlowId((previousRunning) => {
      const currentRunning = previousRunning[flowId];
      if (!currentRunning) return previousRunning;
      const { [flowId]: _finished, ...otherRunning } = previousRunning;
      const nextRunning = update(currentRunning);
      return nextRunning ? { ...otherRunning, [flowId]: nextRunning } : otherRunning;
    });
  }

  function startFlowDetails(flowId: string) {
    if (runningByFlowId[flowId]) return;
    setRunningByFlowId((previousRunning) => ({
      ...previousRunning,
      [flowId]: { startedAt: Date.now(), activityMessages: [], fileCount: undefined },
    }));
    setErrorMessageByFlowId(({ [flowId]: _clearedError, ...otherErrors }) => otherErrors);
    let isSettled = false;

    function fail(errorMessage: string) {
      isSettled = true;
      setErrorMessageByFlowId((previousErrors) => ({ ...previousErrors, [flowId]: errorMessage }));
      updateRunning(flowId, () => undefined);
    }

    void postAndReadServerSentEvents(`/api/big-picture/flow-details?flowId=${encodeURIComponent(flowId)}`, (eventData) => {
      const runEvent = flowDetailsRunEventSchema.parse(JSON.parse(eventData));
      if (runEvent.type === "started") updateRunning(flowId, (running) => ({ ...running, fileCount: runEvent.fileCount }));
      if (runEvent.type === "activity") {
        updateRunning(flowId, (running) => ({ ...running, activityMessages: [...running.activityMessages, runEvent.message] }));
      }
      if (runEvent.type === "failed") fail(runEvent.message);
      if (runEvent.type === "completed") {
        isSettled = true;
        // Every stored copy of the details takes the new run, whatever files or run it was read for.
        queryClient.setQueriesData<Record<string, FlowDetailsRunResponse>>({ queryKey: FLOW_DETAILS_QUERY_KEY }, (storedDetails) => ({
          ...storedDetails,
          [flowId]: runEvent.flowDetailsRun,
        }));
        updateRunning(flowId, () => undefined);
      }
    })
      .then(() => {
        if (!isSettled) fail("The run stopped before it finished.");
      })
      .catch((runError: unknown) => fail(runError instanceof Error ? runError.message : String(runError)));
  }

  return {
    flowDetailsByFlowId: storedQuery.data ?? {},
    isLoading: storedQuery.isPending && bigPictureRun !== undefined,
    runningByFlowId,
    errorMessageByFlowId,
    startFlowDetails,
  };
}
