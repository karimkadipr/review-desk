import { useState } from "react";
import { decisionsRunEventSchema } from "@reviewdesk/shared";
import { applyDecisionsRunEvent } from "../decisions/applyDecisionsRunEvent";
import type { DecisionsRunState } from "../decisions/types";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";

const IDLE_DECISIONS_RUN_STATE: DecisionsRunState = {
  status: "idle",
  sourceSummary: undefined,
  completedDecisionsRun: undefined,
  errorMessage: undefined,
};

export function useDecisionsRun() {
  const [decisionsRunState, setDecisionsRunState] = useState<DecisionsRunState>(IDLE_DECISIONS_RUN_STATE);

  async function startDecisionsRun() {
    setDecisionsRunState((previousState) => ({ ...previousState, status: "running", sourceSummary: undefined, errorMessage: undefined }));

    try {
      await postAndReadServerSentEvents("/api/decisions", (eventData) => {
        const decisionsRunEvent = decisionsRunEventSchema.parse(JSON.parse(eventData));
        setDecisionsRunState((previousState) => applyDecisionsRunEvent(previousState, decisionsRunEvent));
      });
      setDecisionsRunState((previousState) =>
        previousState.status === "running"
          ? { ...previousState, status: "failed", errorMessage: "The server closed the connection before the map was ready." }
          : previousState,
      );
    } catch (decisionsError) {
      const errorMessage = decisionsError instanceof Error ? decisionsError.message : String(decisionsError);
      setDecisionsRunState((previousState) => ({ ...previousState, status: "failed", errorMessage }));
    }
  }

  return { decisionsRunState, startDecisionsRun };
}
