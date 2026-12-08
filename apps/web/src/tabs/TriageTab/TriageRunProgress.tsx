import { useState } from "react";
import { formatDuration, useElapsedMilliseconds } from "../../bigPicture/RunProgress";
import type { TriageRunState } from "../../triage/types";

const PLACEHOLDER_ROW_WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5", "w-3/5", "w-1/2"];

// Triage as it runs, in the same style as the other Claude runs: the time spent and a bar that fills batch by batch.
// Mounted when the run starts, so it counts the time from then.
export function TriageRunProgress({ triageRunState }: { triageRunState: TriageRunState }) {
  const [startedAt] = useState(() => Date.now());
  const elapsedMilliseconds = useElapsedMilliseconds(startedAt);
  const { batchCount, completedBatchCount } = triageRunState;
  const hasBatches = batchCount !== undefined && batchCount > 0;
  // The bar shows real progress once a batch is back; before that it only shows that something is happening.
  const doneShare = hasBatches && completedBatchCount > 0 ? completedBatchCount / batchCount : undefined;

  return (
    <div role="status" aria-live="polite" className="space-y-2 border-b border-border-muted bg-canvas-subtle px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-2 font-medium text-gray-100">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-fg opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-fg" />
          </span>
          {hasBatches ? "Claude is scoring the files" : "Preparing the files"}
        </span>
        <span className="tabular-nums text-gray-300">{formatDuration(elapsedMilliseconds)}</span>
        {hasBatches && (
          <span className="ml-auto tabular-nums text-fg-muted">
            {completedBatchCount} of {batchCount} {batchCount === 1 ? "batch" : "batches"} done
          </span>
        )}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-gray-800">
        {doneShare === undefined ? (
          <div className="run-progress-indeterminate h-full w-1/3 rounded-full bg-accent-fg" />
        ) : (
          <div className="h-full rounded-full bg-accent-fg transition-[width] duration-500" style={{ width: `${doneShare * 100}%` }} />
        )}
      </div>
      <p className="text-xs text-fg-muted">
        {hasBatches
          ? `The files your rules and the cache don't cover go to Claude in ${batchCount} ${batchCount === 1 ? "batch" : "batches"}. Scores appear below as each one comes back.`
          : "Reading the diffs, applying your review rules and checking the cache…"}
      </p>
    </div>
  );
}

// Grey rows where the scored files will appear, until the first batch is back.
export function TriagePlaceholderRows() {
  return (
    <div aria-hidden="true" className="m-4 rounded-md border border-border-default">
      <div className="h-11 border-b border-border-muted" />
      {PLACEHOLDER_ROW_WIDTHS.map((widthClass, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-3 border-b border-border-muted px-4 py-3 last:border-b-0">
          <span className="h-6 w-8 shrink-0 animate-pulse rounded-md bg-gray-800" />
          <span className="flex-1 space-y-1.5">
            <span className={`block h-3 animate-pulse rounded bg-gray-800 ${widthClass}`} />
            <span className="block h-2.5 w-1/3 animate-pulse rounded bg-gray-800/70" />
          </span>
        </div>
      ))}
    </div>
  );
}
