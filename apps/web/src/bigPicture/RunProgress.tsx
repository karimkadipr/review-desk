import { useEffect, useState } from "react";
import type { RunProgress as RunProgressState } from "../api/useBranchRun";

const SHOWN_RECENT_ACTIVITY_COUNT = 4;
// The bar never reaches the end on its own: a run longer than the last one would otherwise look stuck at 100%.
const MAXIMUM_ESTIMATED_SHARE = 0.95;

type RunProgressProps = {
  runProgress: RunProgressState;
  // What the server said the run reads, shown above the activity.
  progressMessage: string | undefined;
  // How long the last real run took, for the bar and "usually"; undefined before the first one.
  usualDurationMilliseconds: number | undefined;
};

// A long Claude run, as it goes: the time spent, how far along it probably is, and what Claude is reading right now.
export function RunProgress({ runProgress, progressMessage, usualDurationMilliseconds }: RunProgressProps) {
  const elapsedMilliseconds = useElapsedMilliseconds(runProgress.startedAt);
  const { activityMessages } = runProgress;
  const readCount = activityMessages.filter((activityMessage) => activityMessage.startsWith("Reading ")).length;
  const searchCount = activityMessages.length - readCount;
  const recentActivityMessages = activityMessages.slice(-SHOWN_RECENT_ACTIVITY_COUNT).reverse();
  const estimatedShare =
    usualDurationMilliseconds === undefined ? undefined : Math.min(elapsedMilliseconds / usualDurationMilliseconds, MAXIMUM_ESTIMATED_SHARE);

  return (
    <div role="status" aria-live="polite" className="space-y-2 border-t border-border-muted bg-canvas-subtle px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-2 font-medium text-gray-100">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-fg opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-fg" />
          </span>
          Claude is working
        </span>
        <span className="tabular-nums text-gray-300">{formatDuration(elapsedMilliseconds)}</span>
        {usualDurationMilliseconds !== undefined && (
          <span className="text-fg-muted">the last run took {formatDuration(usualDurationMilliseconds)}</span>
        )}
        {activityMessages.length > 0 && (
          <span className="ml-auto tabular-nums text-fg-muted">
            {readCount} {readCount === 1 ? "file" : "files"} read · {searchCount} {searchCount === 1 ? "search" : "searches"}
          </span>
        )}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-gray-800">
        {estimatedShare === undefined ? (
          <div className="run-progress-indeterminate h-full w-1/3 rounded-full bg-accent-fg" />
        ) : (
          <div className="h-full rounded-full bg-accent-fg transition-[width] duration-1000 ease-linear" style={{ width: `${estimatedShare * 100}%` }} />
        )}
      </div>
      {progressMessage && <p className="text-xs text-fg-muted">{progressMessage}</p>}
      {recentActivityMessages.length > 0 ? (
        <ol className="space-y-0.5 font-mono text-xs">
          {recentActivityMessages.map((activityMessage, recentIndex) => (
            <li
              key={activityMessages.length - recentIndex}
              className={`truncate ${recentIndex === 0 ? "text-gray-100" : "text-fg-muted"}`}
              style={{ opacity: 1 - recentIndex * 0.2 }}
              title={activityMessage}
            >
              {recentIndex === 0 ? "› " : "  "}
              {activityMessage}
            </li>
          ))}
        </ol>
      ) : (
        <p className="font-mono text-xs text-fg-muted">› Reading the branch and preparing the request…</p>
      )}
    </div>
  );
}

export function useElapsedMilliseconds(startedAt: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalHandle = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalHandle);
  }, []);
  return Math.max(0, now - startedAt);
}

export function formatDuration(milliseconds: number) {
  const totalSeconds = Math.round(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes === 0 ? `${seconds} s` : `${minutes}:${String(seconds).padStart(2, "0")}`;
}
