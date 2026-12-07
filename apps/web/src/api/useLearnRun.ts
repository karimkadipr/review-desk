import { useState } from "react";
import { learnRunEventSchema } from "@reviewdesk/shared";
import { applyLearnRunEvent } from "../learn/applyLearnRunEvent";
import type { LearnRunState } from "../learn/types";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";

const IDLE_LEARN_RUN_STATE: LearnRunState = {
  status: "idle",
  learnItems: [],
  completedBatchCount: 0,
  batchCount: undefined,
  isMerging: false,
  completedLearnRun: undefined,
  errorMessage: undefined,
};

export function useLearnRun() {
  const [learnRunState, setLearnRunState] = useState<LearnRunState>(IDLE_LEARN_RUN_STATE);

  async function startLearnRun() {
    setLearnRunState((previousState) => ({
      ...previousState,
      status: "running",
      completedBatchCount: 0,
      batchCount: undefined,
      isMerging: false,
      completedLearnRun: undefined,
      errorMessage: undefined,
    }));

    try {
      await postAndReadServerSentEvents("/api/learn", (eventData) => {
        const learnRunEvent = learnRunEventSchema.parse(JSON.parse(eventData));
        setLearnRunState((previousState) => applyLearnRunEvent(previousState, learnRunEvent));
      });
      setLearnRunState((previousState) =>
        previousState.status === "running"
          ? { ...previousState, status: "failed", errorMessage: "The server closed the connection before the briefing finished." }
          : previousState,
      );
    } catch (learnError) {
      const errorMessage = learnError instanceof Error ? learnError.message : String(learnError);
      setLearnRunState((previousState) => ({ ...previousState, status: "failed", errorMessage }));
    }
  }

  return { learnRunState, startLearnRun };
}
