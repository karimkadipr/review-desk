import type { LearnRunState } from "../../learn/types";

export function LearnRunStatus({ learnRunState }: { learnRunState: LearnRunState }) {
  const { status, batchCount, completedBatchCount, isMerging, completedLearnRun, errorMessage } = learnRunState;

  if (status === "running") {
    if (isMerging) return <span className="text-sm text-gray-400">Merging repeated topics…</span>;
    if (batchCount === undefined) return <span className="text-sm text-gray-400">Starting…</span>;
    return (
      <span className="text-sm text-gray-400">
        Analyzing with Claude: {completedBatchCount} of {batchCount} {batchCount === 1 ? "batch" : "batches"} done
      </span>
    );
  }
  if (status === "failed") {
    return <span className="text-sm text-red-400">{errorMessage}</span>;
  }
  if (status === "completed" && completedLearnRun) {
    const durationSeconds = (completedLearnRun.durationMilliseconds / 1000).toFixed(1);
    const costNote =
      completedLearnRun.batchCount === 0
        ? "nothing to send to Claude"
        : completedLearnRun.costUsd === 0
          ? "all from cache"
          : `$${completedLearnRun.costUsd.toFixed(3)}`;
    return (
      <span className="text-sm text-gray-400">
        Done in {durationSeconds} s · {completedLearnRun.sentFileCount} {completedLearnRun.sentFileCount === 1 ? "file" : "files"} read ·{" "}
        {costNote}
        {completedLearnRun.failedBatchCount > 0 && (
          <span className="text-red-400">
            {" "}· {completedLearnRun.failedBatchCount} {completedLearnRun.failedBatchCount === 1 ? "batch" : "batches"} failed: run
            again to retry
          </span>
        )}
        {completedLearnRun.mergeFailureMessage && (
          <span className="text-amber-400" title={completedLearnRun.mergeFailureMessage}>
            {" "}· Couldn't merge repeated topics, so some may appear twice
          </span>
        )}
      </span>
    );
  }
  return null;
}
