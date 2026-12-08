import { useEffect, useRef } from "react";
import type { WorkingTreeChangesResponse } from "@reviewdesk/shared";
import { BranchIcon, KebabIcon, RepoIcon, SyncIcon } from "../ui/icons";
import { ClaudeConnectionTestButton } from "./ClaudeConnectionTestButton";
import { RepositoryPicker } from "./RepositoryPicker";

type TopBarProps = {
  workingTreeChanges: WorkingTreeChangesResponse | undefined;
  isRepositoryUnavailable: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
};

// A <details> menu stays open until its summary is clicked again; close it on any click elsewhere, as GitHub's do.
function useCloseOnOutsideClick() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeIfOutside(mouseEvent: MouseEvent) {
      const detailsElement = detailsRef.current;
      if (detailsElement?.open && !detailsElement.contains(mouseEvent.target as Node)) detailsElement.open = false;
    }
    document.addEventListener("mousedown", closeIfOutside);
    return () => document.removeEventListener("mousedown", closeIfOutside);
  }, []);
  return detailsRef;
}

export function TopBar({ workingTreeChanges, isRepositoryUnavailable, isRefreshing, onRefresh }: TopBarProps) {
  const moreMenuRef = useCloseOnOutsideClick();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border-muted bg-canvas-inset px-4">
      <span className="font-semibold text-gray-100">Reviewdesk</span>
      <span className="text-gray-700">/</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <RepoIcon className="text-fg-muted" />
        <RepositoryPicker
          repositoryName={workingTreeChanges?.repositoryName}
          isRepositoryUnavailable={isRepositoryUnavailable}
        />
      </span>
      {workingTreeChanges && (
        <span className="flex min-w-0 items-center gap-1 rounded-md bg-blue-950/40 px-1.5 py-0.5 font-mono text-xs text-blue-300">
          <BranchIcon size={14} />
          <span className="truncate">{workingTreeChanges.branchName}</span>
        </span>
      )}
      {workingTreeChanges && !workingTreeChanges.hasCommits && (
        <span className="text-xs text-attention-fg">No commits yet</span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex h-7 items-center gap-1.5 rounded-md border border-border-default bg-gray-900 px-3 text-xs font-medium text-gray-100 hover:bg-gray-800 disabled:text-fg-muted"
        >
          <SyncIcon size={14} className={isRefreshing ? "animate-spin" : ""} />
          Refresh
        </button>
        <details ref={moreMenuRef} className="relative">
          <summary
            aria-label="More"
            title="More"
            className="flex h-7 w-7 cursor-pointer list-none items-center justify-center rounded-md border border-border-default bg-gray-900 text-fg-muted hover:bg-gray-800 hover:text-gray-100 [&::-webkit-details-marker]:hidden"
          >
            <KebabIcon />
          </summary>
          <div className="absolute right-0 z-30 mt-1 w-80 rounded-md border border-border-default bg-canvas-subtle p-3 shadow-xl shadow-black/50">
            <ClaudeConnectionTestButton />
          </div>
        </details>
      </div>
    </header>
  );
}
