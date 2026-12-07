import type { WorkingTreeChangesResponse } from "@reviewdesk/shared";
import { ClaudeConnectionTestButton } from "./ClaudeConnectionTestButton";
import { RepositoryPicker } from "./RepositoryPicker";

type TopBarProps = {
  workingTreeChanges: WorkingTreeChangesResponse | undefined;
  isRepositoryUnavailable: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
};

export function TopBar({ workingTreeChanges, isRepositoryUnavailable, isRefreshing, onRefresh }: TopBarProps) {
  return (
    <header className="flex items-center gap-4 border-b border-gray-800 bg-gray-900 px-4 py-2">
      <h1 className="text-base font-semibold text-gray-100">Reviewdesk</h1>
      <RepositoryPicker
        repositoryName={workingTreeChanges?.repositoryName}
        isRepositoryUnavailable={isRepositoryUnavailable}
      />
      {workingTreeChanges && (
        <div className="flex items-center gap-3 text-sm text-gray-400">
          <span className="rounded bg-gray-800 px-2 py-0.5 font-mono text-xs text-gray-300">
            {workingTreeChanges.branchName}
          </span>
          <span>
            {workingTreeChanges.changedFiles.length} changed{" "}
            {workingTreeChanges.changedFiles.length === 1 ? "file" : "files"}
          </span>
          {!workingTreeChanges.hasCommits && <span className="text-amber-400">No commits yet</span>}
        </div>
      )}
      <div className="ml-auto min-w-0">
        <ClaudeConnectionTestButton />
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={isRefreshing}
        className="shrink-0 rounded border border-gray-600 bg-gray-800 px-3 py-1 text-sm font-medium text-gray-200 hover:bg-gray-700 disabled:opacity-50"
      >
        {isRefreshing ? "Refreshing…" : "Refresh"}
      </button>
    </header>
  );
}
