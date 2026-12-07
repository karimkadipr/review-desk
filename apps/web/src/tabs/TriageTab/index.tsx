import { useState } from "react";
import type { TriagedFile } from "@reviewdesk/shared";
import { findScoreTier } from "../../triage/findScoreTier";
import type { ScoreTier, TriageRunState } from "../../triage/types";
import { TriageFileRow } from "./TriageFileRow";
import { TriageFilterChips } from "./TriageFilterChips";
import { TriageRunStatus } from "./TriageRunStatus";
import type { TriageFilterId } from "./types";

type TriageTabProps = {
  triageRunState: TriageRunState;
  currentTriagedFiles: TriagedFile[];
  changedFileCount: number;
  untriagedFileCount: number;
  selectedFilePath: string | undefined;
  reviewedFilePaths: ReadonlySet<string>;
  onRunTriage: () => void;
  onFileOpen: (filePath: string) => void;
  onFileReviewedChange: (filePath: string, isReviewed: boolean) => void;
};

export function TriageTab({
  triageRunState,
  currentTriagedFiles,
  changedFileCount,
  untriagedFileCount,
  selectedFilePath,
  reviewedFilePaths,
  onRunTriage,
  onFileOpen,
  onFileReviewedChange,
}: TriageTabProps) {
  const [selectedFilterId, setSelectedFilterId] = useState<TriageFilterId>("all");
  const isRunning = triageRunState.status === "running";
  const hasResults = currentTriagedFiles.length > 0;

  const fileCountByScoreTier: Record<ScoreTier, number> = { "must-read": 0, skim: 0, skip: 0, unscored: 0 };
  currentTriagedFiles.forEach((triagedFile) => {
    fileCountByScoreTier[findScoreTier(triagedFile.score)] += 1;
  });
  const visibleTriagedFiles =
    selectedFilterId === "all"
      ? currentTriagedFiles
      : currentTriagedFiles.filter((triagedFile) => findScoreTier(triagedFile.score) === selectedFilterId);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-gray-800 px-4 py-3">
        <button
          type="button"
          onClick={onRunTriage}
          disabled={isRunning || changedFileCount === 0}
          className="shrink-0 rounded bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {isRunning ? "Running…" : hasResults ? "Run again" : "Run triage"}
        </button>
        <TriageRunStatus triageRunState={triageRunState} />
      </div>

      {hasResults && (
        <div className="flex shrink-0 flex-col gap-3 border-b border-gray-800 px-4 py-3">
          <p className="text-sm text-gray-300">
            <span className="font-semibold text-red-400">{fileCountByScoreTier["must-read"]} must read</span>
            {" · "}
            <span className="font-semibold text-amber-400">{fileCountByScoreTier.skim} skim</span>
            {" · "}
            <span className="text-gray-400">{fileCountByScoreTier.skip} skip</span>
            {fileCountByScoreTier.unscored > 0 && <span className="text-gray-400"> · {fileCountByScoreTier.unscored} unscored</span>}
            <span className="font-semibold text-green-400">
              {" "}· {reviewedFilePaths.size}/{changedFileCount} reviewed
            </span>
            {untriagedFileCount > 0 && !isRunning && (
              <span className="text-amber-400">
                {" "}· {untriagedFileCount} {untriagedFileCount === 1 ? "file has" : "files have"} changed since this run
              </span>
            )}
          </p>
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
        </div>
      )}

      {hasResults ? (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {visibleTriagedFiles.map((triagedFile) => (
            <TriageFileRow
              key={triagedFile.path}
              triagedFile={triagedFile}
              isSelected={triagedFile.path === selectedFilePath}
              isReviewed={reviewedFilePaths.has(triagedFile.path)}
              onFileOpen={onFileOpen}
              onReviewedChange={onFileReviewedChange}
            />
          ))}
        </ul>
      ) : (
        !isRunning && (
          <div className="max-w-xl p-6 text-sm text-gray-400">
            <p>
              Triage scores every changed file from 1 to 10 for how carefully a human should review it, with a
              one-line reason.
            </p>
            <p className="mt-2 text-gray-400">
              Files matched by .review-tiers.yml and secret files are scored without Claude. Results are cached, so
              running again with no changes is instant and free.
            </p>
          </div>
        )
      )}
    </div>
  );
}
