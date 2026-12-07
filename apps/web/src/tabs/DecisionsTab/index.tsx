import { useMemo, useState } from "react";
import type { ChangedFile } from "@reviewdesk/shared";
import {
  EMPTY_DECISION_FILTERS,
  filterDecisions,
  listDecisionAreas,
} from "../../decisions/filterDecisions";
import type {
  DecisionFilters,
  DecisionsRunState,
  DecisionsView,
} from "../../decisions/types";
import { countFilesChangedSinceRun } from "../../learn/countFilesChangedSinceRun";
import { DecisionDetailsPanel } from "./DecisionDetailsPanel";
import { DecisionFilterBar } from "./DecisionFilterBar";
import { DecisionLogHint } from "./DecisionLogHint";
import { DecisionMap } from "./DecisionMap";
import { DecisionsRunStatus } from "./DecisionsRunStatus";
import { DecisionTimeline } from "./DecisionTimeline";

type DecisionsTabProps = {
  decisionsRunState: DecisionsRunState;
  changedFiles: readonly ChangedFile[];
  selectedFilePath: string | undefined;
  onRunDecisions: () => void;
  onFileOpen: (filePath: string) => void;
};

export function DecisionsTab({
  decisionsRunState,
  changedFiles,
  selectedFilePath,
  onRunDecisions,
  onFileOpen,
}: DecisionsTabProps) {
  const [decisionsView, setDecisionsView] = useState<DecisionsView>("map");
  const [decisionFilters, setDecisionFilters] = useState<DecisionFilters>(
    EMPTY_DECISION_FILTERS,
  );
  const [selectedDecisionId, setSelectedDecisionId] = useState<string>();
  const { completedDecisionsRun, status } = decisionsRunState;
  const isRunning = status === "running";

  // Memoized so the map lays itself out again only when what it shows changes.
  const allDecisions = useMemo(
    () => completedDecisionsRun?.decisions ?? [],
    [completedDecisionsRun],
  );
  const edges = useMemo(
    () => completedDecisionsRun?.edges ?? [],
    [completedDecisionsRun],
  );
  const areas = useMemo(() => listDecisionAreas(allDecisions), [allDecisions]);
  const shownDecisions = useMemo(
    () => filterDecisions(allDecisions, decisionFilters),
    [allDecisions, decisionFilters],
  );

  const selectedChangedFile = changedFiles.find(
    (changedFile) => changedFile.path === selectedFilePath,
  );
  const highlightedDecisionIds = useMemo(() => {
    if (!selectedChangedFile) return undefined;
    const selectedPaths = [
      selectedChangedFile.path,
      selectedChangedFile.previousPath,
    ].filter(Boolean);
    return new Set(
      allDecisions
        .filter((decision) =>
          decision.files.some((filePath) => selectedPaths.includes(filePath)),
        )
        .map((decision) => decision.id),
    );
  }, [allDecisions, selectedChangedFile]);

  const selectedDecision = allDecisions.find(
    (decision) => decision.id === selectedDecisionId,
  );
  const changedFilePaths = new Set(
    changedFiles.map((changedFile) => changedFile.path),
  );
  const filesChangedSinceRunCount =
    completedDecisionsRun && !isRunning
      ? countFilesChangedSinceRun(
          completedDecisionsRun.diffHashByPath,
          changedFiles,
        )
      : 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-gray-800 px-4 py-3">
        <button
          type="button"
          onClick={onRunDecisions}
          disabled={isRunning}
          className="shrink-0 rounded bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {isRunning
            ? "Running…"
            : completedDecisionsRun
              ? "Run again"
              : "Map decisions"}
        </button>
        <DecisionsRunStatus decisionsRunState={decisionsRunState} />
      </div>

      {completedDecisionsRun && (
        <>
          {filesChangedSinceRunCount > 0 && (
            <p className="shrink-0 border-b border-gray-800 px-4 py-2 text-sm text-amber-400">
              {filesChangedSinceRunCount}{" "}
              {filesChangedSinceRunCount === 1 ? "file has" : "files have"}{" "}
              changed since this map: run again to update it.
            </p>
          )}
          {selectedChangedFile && highlightedDecisionIds && (
            <p className="shrink-0 border-b border-gray-800 bg-blue-950/50 px-4 py-1.5 text-xs text-blue-200">
              {highlightedDecisionIds.size === 0
                ? `No decision names ${selectedChangedFile.path}.`
                : `Highlighting ${highlightedDecisionIds.size} ${highlightedDecisionIds.size === 1 ? "decision" : "decisions"} that touched ${selectedChangedFile.path}.`}
            </p>
          )}
          {allDecisions.length > 0 && (
            <DecisionFilterBar
              decisionsView={decisionsView}
              onDecisionsViewChange={setDecisionsView}
              decisionFilters={decisionFilters}
              onDecisionFiltersChange={setDecisionFilters}
              areas={areas}
              shownDecisionCount={shownDecisions.length}
              totalDecisionCount={allDecisions.length}
            />
          )}
        </>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {completedDecisionsRun && allDecisions.length > 0 ? (
            decisionsView === "map" ? (
              <DecisionMap
                decisions={shownDecisions}
                edges={edges}
                areas={areas}
                selectedDecisionId={selectedDecisionId}
                highlightedDecisionIds={highlightedDecisionIds}
                onDecisionSelect={setSelectedDecisionId}
              />
            ) : (
              <DecisionTimeline
                decisions={shownDecisions}
                selectedDecisionId={selectedDecisionId}
                highlightedDecisionIds={highlightedDecisionIds}
                onDecisionSelect={setSelectedDecisionId}
              />
            )
          ) : (
            !isRunning && (
              <div className="space-y-3 overflow-y-auto p-4 text-sm text-gray-400">
                {completedDecisionsRun ? (
                  <p>Claude found no decisions supported by the sources.</p>
                ) : (
                  <p className="max-w-xl">
                    Decisions maps the choices the AI made while building this
                    change, from its decision log, your Claude Code session
                    transcripts since the last commit and, as a last resort, the
                    diff. Click a decision to see the question, the option
                    chosen and the ones rejected.
                  </p>
                )}
                {(completedDecisionsRun?.sourceSummary.logEntryCount ?? 0) ===
                  0 && (
                  <DecisionLogHint
                    decisionLogPath={
                      completedDecisionsRun?.sourceSummary.decisionLogPath ??
                      ".ai/decisions.jsonl"
                    }
                  />
                )}
              </div>
            )
          )}
        </div>
        {selectedDecision && completedDecisionsRun && (
          <DecisionDetailsPanel
            decision={selectedDecision}
            decisions={allDecisions}
            edges={edges}
            changedFilePaths={changedFilePaths}
            onFileOpen={onFileOpen}
            onDecisionSelect={setSelectedDecisionId}
            onClose={() => setSelectedDecisionId(undefined)}
          />
        )}
      </div>
      {completedDecisionsRun &&
        allDecisions.length > 0 &&
        completedDecisionsRun.sourceSummary.logEntryCount === 0 && (
          <details className="shrink-0 border-t border-gray-800 px-4 py-2 text-xs text-gray-400">
            <summary className="cursor-pointer">
              No decision log: how to get a more reliable map
            </summary>
            <div className="mt-2">
              <DecisionLogHint
                decisionLogPath={
                  completedDecisionsRun.sourceSummary.decisionLogPath
                }
              />
            </div>
          </details>
        )}
    </div>
  );
}
