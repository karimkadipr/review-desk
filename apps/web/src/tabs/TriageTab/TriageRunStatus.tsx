import type { TriageRunState } from "../../triage/types";

type TriageRunStatusProps = {
  triageRunState: TriageRunState;
};

export function TriageRunStatus({ triageRunState }: TriageRunStatusProps) {
  const { status, batchCount, completedBatchCount, completedTriageRun, errorMessage } = triageRunState;

  if (status === "running") {
    if (batchCount === undefined) return <span className="text-sm text-gray-400">Starting…</span>;
    if (batchCount === 0) return <span className="text-sm text-gray-400">Reading the cache…</span>;
    return (
      <span className="text-sm text-gray-400">
        Analyzing with Claude: {completedBatchCount} of {batchCount} {batchCount === 1 ? "batch" : "batches"} done
      </span>
    );
  }
  if (status === "failed") {
    return <span className="text-sm text-red-400">{errorMessage}</span>;
  }
  if (status === "completed" && completedTriageRun) {
    const durationSeconds = (completedTriageRun.durationMilliseconds / 1000).toFixed(1);
    const cacheNote =
      completedTriageRun.batchCount === 0
        ? completedTriageRun.cachedFileCount > 0
          ? "all from cache"
          : "nothing needed Claude"
        : `${completedTriageRun.cachedFileCount} from cache · $${completedTriageRun.costUsd.toFixed(3)}`;
    return (
      <span className="text-sm text-gray-400">
        Done in {durationSeconds} s · {cacheNote}
        {completedTriageRun.failedBatchCount > 0 && (
          <span className="text-red-400">
            {" "}· {completedTriageRun.failedBatchCount} {completedTriageRun.failedBatchCount === 1 ? "batch" : "batches"} failed: run again to retry
          </span>
        )}
      </span>
    );
  }
  return null;
}
