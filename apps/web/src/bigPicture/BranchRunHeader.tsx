import type { BranchComparison } from "@reviewdesk/shared";
import { formatTimeAgo } from "../agentContext/formatTimeAgo";
import type { BranchRunState } from "../api/useBranchRun";
import { AlertIcon, BranchIcon } from "../ui/icons";
import { RunProgress } from "./RunProgress";

type RunMeta = {
  isCurrent: boolean;
  isFromCache: boolean;
  generatedAt: string;
  costUsd: number;
  durationMilliseconds: number;
};

type BranchRunHeaderProps<Run extends RunMeta> = {
  runState: BranchRunState<Run>;
  firstRunLabel: string;
  onRun: () => void;
};

// The top of each big-picture view: the run button, and whether the result is up to date. What is compared is shown
// above, in the tab bar.
export function BranchRunHeader<Run extends RunMeta>({ runState, firstRunLabel, onRun }: BranchRunHeaderProps<Run>) {
  const { status, run, progressMessage, runProgress, errorMessage } = runState;
  const isRunning = status === "running";

  return (
    <div className="shrink-0 border-b border-border-muted">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <span className="ml-auto flex items-center gap-3 text-xs text-fg-muted">
          {status === "failed" && <span className="text-danger-fg">{errorMessage}</span>}
          {!isRunning && status !== "failed" && run && (
            <span title={run.isFromCache ? undefined : `${Math.round(run.durationMilliseconds / 1000)} s · $${run.costUsd.toFixed(2)}`}>
              Generated {formatTimeAgo(run.generatedAt)}
            </span>
          )}
          <button
            type="button"
            onClick={onRun}
            disabled={isRunning || status === "loading"}
            className={`flex h-7 shrink-0 items-center rounded-md border px-3 text-xs font-medium disabled:opacity-50 ${
              run
                ? "border-border-default text-gray-200 hover:bg-canvas-subtle"
                : "border-white/10 bg-primary-button text-white hover:bg-primary-button-hover"
            }`}
          >
            {isRunning ? "Running…" : run ? "Run again" : firstRunLabel}
          </button>
        </span>
      </div>
      {isRunning && runProgress && (
        <RunProgress
          runProgress={runProgress}
          progressMessage={progressMessage}
          // A cached result took no time, so it says nothing about how long Claude takes.
          usualDurationMilliseconds={run && !run.isFromCache ? run.durationMilliseconds : undefined}
        />
      )}
      {run && !run.isCurrent && !isRunning && (
        <p className="flex items-center gap-2 border-t border-border-muted px-4 py-2 text-sm text-gray-300">
          <AlertIcon size={14} className="shrink-0 text-attention-fg" />
          The branch has changed since this was generated. Run again to include the latest work.
        </p>
      )}
    </div>
  );
}

export function BranchComparisonLine({
  branchComparison,
  onOpenSettings,
}: {
  branchComparison: BranchComparison;
  // Absent on the Settings tab itself.
  onOpenSettings?: () => void;
}) {
  const { currentBranchName, baseRef, commits, changedFileCount, note } = branchComparison;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
      <BranchIcon size={13} />
      {baseRef && branchComparison.mergeBaseCommit ? (
        <span>
          <BranchName name={currentBranchName} /> against <BranchName name={baseRef} /> · {commits.length}{" "}
          {commits.length === 1 ? "commit" : "commits"} + uncommitted · {changedFileCount}{" "}
          {changedFileCount === 1 ? "file" : "files"}
        </span>
      ) : (
        <span>
          <BranchName name={currentBranchName} /> · {changedFileCount} uncommitted {changedFileCount === 1 ? "file" : "files"}
        </span>
      )}
      {onOpenSettings && (
        <button type="button" onClick={onOpenSettings} className="text-accent-fg hover:underline">
          Change base
        </button>
      )}
      {note && <span className="basis-full text-attention-fg">{note}</span>}
    </div>
  );
}

function BranchName({ name }: { name: string }) {
  return <span className="font-mono text-gray-200">{name}</span>;
}
