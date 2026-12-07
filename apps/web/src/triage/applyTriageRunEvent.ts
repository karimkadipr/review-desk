import { sortTriagedFiles } from "@reviewdesk/shared";
import type { TriagedFile, TriageRunEvent } from "@reviewdesk/shared";
import type { TriageRunState } from "./types";

function replaceTriagedFilesByPath(previousTriagedFiles: readonly TriagedFile[], newTriagedFiles: readonly TriagedFile[]) {
  const triagedFileByPath = new Map(previousTriagedFiles.map((triagedFile) => [triagedFile.path, triagedFile]));
  newTriagedFiles.forEach((triagedFile) => triagedFileByPath.set(triagedFile.path, triagedFile));
  return sortTriagedFiles([...triagedFileByPath.values()]);
}

// During a re-run the previous scores stay until each file's new score arrives; "completed" sets the final list.
export function applyTriageRunEvent(triageRunState: TriageRunState, triageRunEvent: TriageRunEvent): TriageRunState {
  switch (triageRunEvent.type) {
    case "started":
      return {
        ...triageRunState,
        triagedFiles: replaceTriagedFilesByPath(triageRunState.triagedFiles, triageRunEvent.triagedFiles),
        completedBatchCount: 0,
        batchCount: triageRunEvent.batchCount,
      };
    case "batch-completed":
      return {
        ...triageRunState,
        triagedFiles: replaceTriagedFilesByPath(triageRunState.triagedFiles, triageRunEvent.triagedFiles),
        completedBatchCount: triageRunEvent.completedBatchCount,
        batchCount: triageRunEvent.batchCount,
      };
    case "completed":
      return {
        ...triageRunState,
        status: "completed",
        triagedFiles: triageRunEvent.triageRun.triagedFiles,
        completedTriageRun: triageRunEvent.triageRun,
      };
    case "failed":
      return { ...triageRunState, status: "failed", errorMessage: triageRunEvent.message };
  }
}
