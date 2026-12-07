import type { DecisionsRunEvent } from "@reviewdesk/shared";
import type { DecisionsRunState } from "./types";

// The previous map stays on screen while a new run is going, and is replaced only when the run completes.
export function applyDecisionsRunEvent(
  previousState: DecisionsRunState,
  decisionsRunEvent: DecisionsRunEvent,
): DecisionsRunState {
  switch (decisionsRunEvent.type) {
    case "started":
      return {
        ...previousState,
        sourceSummary: decisionsRunEvent.sourceSummary,
      };
    case "completed":
      return {
        status: "completed",
        sourceSummary: decisionsRunEvent.decisionsRun.sourceSummary,
        completedDecisionsRun: decisionsRunEvent.decisionsRun,
        errorMessage: undefined,
      };
    case "failed":
      return {
        ...previousState,
        status: "failed",
        errorMessage: decisionsRunEvent.message,
      };
  }
}
