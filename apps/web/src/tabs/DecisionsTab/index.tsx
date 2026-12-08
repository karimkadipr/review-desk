import { useState } from "react";
import type { DecisionsRunResponse } from "@reviewdesk/shared";
import type { BranchRunState } from "../../api/useBranchRun";
import type { ItemReviews } from "../../api/useItemReviews";
import { BranchRunHeader } from "../../bigPicture/BranchRunHeader";
import { groupByArea } from "../../bigPicture/groupByArea";
import { useReviewShortcut } from "../../review/ReviewControls";
import { decisionReviewItem } from "../../review/reviewItems";
import { DecisionList } from "./DecisionList";
import { DecisionLogHint } from "./DecisionLogHint";
import { DecisionPanel } from "./DecisionPanel";

type DecisionsTabProps = {
  decisionsRunState: BranchRunState<DecisionsRunResponse>;
  openableFilePaths: ReadonlySet<string>;
  itemReviews: ItemReviews;
  onRunDecisions: () => void;
  onFileOpen: (filePath: string) => void;
};

// The choices behind the whole branch: a list grouped by feature on the left, the chosen one on the right as a short
// story (what had to be solved, what was decided, why) and the tables, queries and endpoints that came out of it.
// Each half scrolls on its own, so picking a decision never scrolls the page.
export function DecisionsTab({ decisionsRunState, openableFilePaths, itemReviews, onRunDecisions, onFileOpen }: DecisionsTabProps) {
  const decisionsRun = decisionsRunState.run;
  const decisionGroups = groupByArea(decisionsRun?.decisions ?? []);
  const hasNoDecisionLog = (decisionsRun?.sourceSummary.logEntryCount ?? 0) === 0;
  const orderedDecisions = decisionGroups.flatMap(({ items }) => items);
  const [selectedDecisionId, setSelectedDecisionId] = useState<string>();
  // A new run may not have the selected decision any more: the first one is shown instead.
  const selectedIndex = Math.max(
    orderedDecisions.findIndex((decision) => decision.id === selectedDecisionId),
    0,
  );
  const selectedDecision = orderedDecisions[selectedIndex];
  const selectedReviewStatus = selectedDecision ? itemReviews.readStatus(decisionReviewItem(selectedDecision)) : undefined;
  function setSelectedReviewed(isReviewed: boolean) {
    if (selectedDecision) itemReviews.setReviewed(decisionReviewItem(selectedDecision), isReviewed);
  }
  useReviewShortcut(selectedDecision ? () => setSelectedReviewed(selectedReviewStatus !== "reviewed") : undefined);

  return (
    <div className="flex h-full flex-col">
      <BranchRunHeader
        runState={decisionsRunState}
        firstRunLabel="Explain the decisions"
        onRun={onRunDecisions}
      />
      {decisionsRun && selectedDecision ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="shrink-0 border-border-muted max-lg:border-b lg:w-80 lg:overflow-y-auto lg:border-r">
            <DecisionList
              decisionGroups={decisionGroups}
              selectedDecisionId={selectedDecision.id}
              readReviewStatus={(decision) => itemReviews.readStatus(decisionReviewItem(decision))}
              onDecisionSelect={setSelectedDecisionId}
            />
            {hasNoDecisionLog && (
              <details className="mx-3 mb-3 text-xs text-fg-muted">
                <summary className="cursor-pointer">No decision log: how to get more reliable decisions</summary>
                <div className="mt-2">
                  <DecisionLogHint decisionLogPath={decisionsRun.sourceSummary.decisionLogPath} />
                </div>
              </details>
            )}
          </aside>
          <div className="min-w-0 flex-1 lg:overflow-y-auto">
            <DecisionPanel
              key={selectedDecision.id}
              decision={selectedDecision}
              position={selectedIndex + 1}
              decisionCount={orderedDecisions.length}
              reviewStatus={selectedReviewStatus ?? "unreviewed"}
              onReviewedChange={setSelectedReviewed}
              openableFilePaths={openableFilePaths}
              onFileOpen={onFileOpen}
              onStep={(offset) => {
                const steppedDecision = orderedDecisions[selectedIndex + offset];
                if (steppedDecision) setSelectedDecisionId(steppedDecision.id);
              }}
            />
          </div>
        </div>
      ) : (
        decisionsRunState.status !== "running" &&
        decisionsRunState.status !== "loading" && (
          <div className="max-w-2xl space-y-3 p-6 text-gray-300">
            {decisionsRun ? (
              <p>{describeEmptyRun(decisionsRun)}</p>
            ) : (
              <>
                <p>
                  Decisions explains the choices behind this whole branch, every commit plus uncommitted work: what had
                  to be solved, what was decided and why, and the tables, queries and endpoints that came out of it.
                </p>
                <p className="text-fg-muted">
                  Claude reads the decision log if there is one, your Claude Code sessions since the branch started, the
                  commits and the diff, and can open files in the repository (read-only) to quote the code. A run is
                  capped at $3 and its result is kept, so opening this tab again is free.
                </p>
              </>
            )}
            {hasNoDecisionLog && <DecisionLogHint decisionLogPath=".ai/decisions.jsonl" />}
          </div>
        )
      )}
    </div>
  );
}

// Why a finished run has no decisions: nothing to read is a different answer from nothing found.
function describeEmptyRun({ sourceSummary, branchComparison }: DecisionsRunResponse) {
  const hasNothingToRead =
    sourceSummary.commitCount === 0 && sourceSummary.sentFileCount === 0 && sourceSummary.logEntryCount === 0 &&
    sourceSummary.transcriptMessageCount === 0;
  if (!hasNothingToRead) return "Claude found no decisions supported by the sources.";
  return `There was nothing to read: compared with ${branchComparison.baseRef ?? "its base"}, this branch has no commits, no changes and no Claude Code messages. If it was already merged, pick the branch it started from in Settings.`;
}
