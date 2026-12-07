import { useState } from "react";
import { triageRunEventSchema } from "@reviewdesk/shared";
import { applyTriageRunEvent } from "../triage/applyTriageRunEvent";
import type { TriageRunState } from "../triage/types";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";

const IDLE_TRIAGE_RUN_STATE: TriageRunState = {
  status: "idle",
  triagedFiles: [],
  completedBatchCount: 0,
  batchCount: undefined,
  completedTriageRun: undefined,
  errorMessage: undefined,
};

export function useTriageRun() {
  const [triageRunState, setTriageRunState] = useState<TriageRunState>(IDLE_TRIAGE_RUN_STATE);

  async function startTriageRun() {
    setTriageRunState((previousState) => ({
      ...previousState,
      status: "running",
      completedBatchCount: 0,
      batchCount: undefined,
      completedTriageRun: undefined,
      errorMessage: undefined,
    }));

    try {
      await postAndReadServerSentEvents("/api/triage", (eventData) => {
        const triageRunEvent = triageRunEventSchema.parse(JSON.parse(eventData));
        setTriageRunState((previousState) => applyTriageRunEvent(previousState, triageRunEvent));
      });
      setTriageRunState((previousState) =>
        previousState.status === "running"
          ? { ...previousState, status: "failed", errorMessage: "The server closed the connection before triage finished." }
          : previousState,
      );
    } catch (triageError) {
      const errorMessage = triageError instanceof Error ? triageError.message : String(triageError);
      setTriageRunState((previousState) => ({ ...previousState, status: "failed", errorMessage }));
    }
  }

  return { triageRunState, startTriageRun };
}
