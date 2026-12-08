import { useState } from "react";
import type { StagingState, TriagedFile } from "@reviewdesk/shared";
import { findScoreTier } from "../../triage/findScoreTier";
import type { ScoreTier, TriageRunState } from "../../triage/types";
import { StageByScoreBar } from "./StageByScoreBar";
import { TriageFileRow } from "./TriageFileRow";
import { TriageFilterChips } from "./TriageFilterChips";
import { TriageRulesBox } from "./TriageRulesBox";
import { TriagePlaceholderRows, TriageRunProgress } from "./TriageRunProgress";
import { TriageRunStatus } from "./TriageRunStatus";
import type { TriageFilterId } from "./types";

type TriageTabProps = {
  triageRunState: TriageRunState;
  currentTriagedFiles: TriagedFile[];
  changedFileCount: number;
  untriagedFileCount: number;
  selectedFilePath: string | undefined;
  stagingStateByPath: ReadonlyMap<string, StagingState>;
  isStagingPending: boolean;
  onRunTriage: () => void;
  onFileOpen: (filePath: string) => void;
  onStagedChange: (paths: readonly string[], isStaged: boolean) => void;
};

export function TriageTab({
  triageRunState,
  currentTriagedFiles,
  changedFileCount,
  untriagedFileCount,
  selectedFilePath,
  stagingStateByPath,
  isStagingPending,
  onRunTriage,
  onFileOpen,
  onStagedChange,
}: TriageTabProps) {
  const stagedFileCount = [...stagingStateByPath.values()].filter((stagingState) => stagingState === "staged").length;
  const [selectedFilterId, setSelectedFilterId] =
    useState<TriageFilterId>("all");
  const isRunning = triageRunState.status === "running";
  const hasResults = currentTriagedFiles.length > 0;

  const fileCountByScoreTier: Record<ScoreTier, number> = {
    "must-read": 0,
    skim: 0,
    skip: 0,
    unscored: 0,
  };
  currentTriagedFiles.forEach((triagedFile) => {
    fileCountByScoreTier[findScoreTier(triagedFile.score)] += 1;
  });
  // Most important first: highest score at the top, unscored files last, then by path.
  const visibleTriagedFiles = currentTriagedFiles
    .filter((triagedFile) => selectedFilterId === "all" || findScoreTier(triagedFile.score) === selectedFilterId)
    .sort(
    (firstFile, secondFile) =>
      (secondFile.score ?? 0) - (firstFile.score ?? 0) || firstFile.path.localeCompare(secondFile.path),
  );

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-border-muted px-4 py-2.5">
        <span className="min-w-0 text-xs text-fg-muted">
          {!isRunning && <TriageRunStatus triageRunState={triageRunState} />}
        </span>
        <button
          type="button"
          onClick={onRunTriage}
          disabled={isRunning || changedFileCount === 0}
          className={`ml-auto flex h-7 shrink-0 items-center rounded-md border px-3 text-xs font-medium disabled:opacity-50 ${
            hasResults
              ? "border-border-default text-gray-200 hover:bg-canvas-subtle"
              : "border-white/10 bg-primary-button text-white hover:bg-primary-button-hover"
          }`}
        >
          {isRunning ? "Running…" : hasResults ? "Run again" : "Run triage"}
        </button>
      </div>

      {isRunning && <TriageRunProgress triageRunState={triageRunState} />}

      <TriageRulesBox hasResults={hasResults} />

      {untriagedFileCount > 0 && !isRunning && (
        <p className="mx-4 mt-4 rounded-md border border-attention-fg/40 bg-attention-fg/10 px-4 py-2 text-gray-100">
          {untriagedFileCount}{" "}
          {untriagedFileCount === 1 ? "file has" : "files have"} changed since
          this run. Run triage again to score{" "}
          {untriagedFileCount === 1 ? "it" : "them"}.
        </p>
      )}
      {hasResults ? (
        <div className="m-4 rounded-md border border-border-default">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-t-md border-b border-border-muted px-4 py-2.5">
            <TriageFilterChips
              selectedFilterId={selectedFilterId}
              fileCountByFilterId={{
                all: currentTriagedFiles.length,
                "must-read": fileCountByScoreTier["must-read"],
                skim: fileCountByScoreTier.skim,
                skip: fileCountByScoreTier.skip,
              }}
              onFilterSelect={setSelectedFilterId}
            />
            <ReviewProgress
              reviewedCount={stagedFileCount}
              totalCount={changedFileCount}
            />
          </div>
          <StageByScoreBar
            triagedFiles={currentTriagedFiles}
            stagingStateByPath={stagingStateByPath}
            isStagingPending={isStagingPending}
            onStagedChange={onStagedChange}
          />
          {visibleTriagedFiles.length === 0 && (
            <p className="px-4 py-6 text-center text-fg-muted">
              No files in this group.
            </p>
          )}
          <ul>
            {visibleTriagedFiles.map((triagedFile) => (
              <TriageFileRow
                key={triagedFile.path}
                triagedFile={triagedFile}
                isSelected={triagedFile.path === selectedFilePath}
                stagingState={stagingStateByPath.get(triagedFile.path) ?? "unstaged"}
                isStagingPending={isStagingPending}
                onFileOpen={onFileOpen}
                onStagedChange={(path, isStaged) => onStagedChange([path], isStaged)}
              />
            ))}
          </ul>
        </div>
      ) : isRunning ? (
        <TriagePlaceholderRows />
      ) : (
        (
          <div className="max-w-xl p-6 text-gray-300">
            <p>
              Triage scores every changed file from 1 to 10 for how carefully a
              human should review it, with a one-line reason.
            </p>
            <p className="mt-2 text-fg-muted">
              Files matched by .review-tiers.yml and secret files are scored
              without Claude. Results are cached, so running again with no
              changes is instant and free.
            </p>
          </div>
        )
      )}
    </div>
  );
}

// GitHub's progress next to "files viewed": how much of the change has been staged, which is how a file is marked reviewed.
function ReviewProgress({
  reviewedCount,
  totalCount,
}: {
  reviewedCount: number;
  totalCount: number;
}) {
  const reviewedShare =
    totalCount === 0 ? 0 : Math.min(reviewedCount / totalCount, 1);
  return (
    <span className="ml-auto flex items-center gap-2 text-xs text-fg-muted">
      {reviewedCount} of {totalCount} staged
      <span className="h-2 w-24 overflow-hidden rounded-full bg-gray-800">
        <span
          className="block h-full rounded-full bg-success-fg"
          style={{ width: `${reviewedShare * 100}%` }}
        />
      </span>
    </span>
  );
}
