import { useState } from "react";
import type { RisksRunResponse } from "@reviewdesk/shared";
import type { BranchRunState } from "../../api/useBranchRun";
import type { ItemReviews } from "../../api/useItemReviews";
import { BranchRunHeader } from "../../bigPicture/BranchRunHeader";
import { useReviewShortcut } from "../../review/ReviewControls";
import { impactReviewItem } from "../../review/reviewItems";
import { ImpactList } from "./ImpactList";
import { ImpactPanel } from "./ImpactPanel";

type ImpactTabProps = {
  risksRunState: BranchRunState<RisksRunResponse>;
  openableFilePaths: ReadonlySet<string>;
  itemReviews: ItemReviews;
  onRunRisks: () => void;
  onFileOpen: (filePath: string) => void;
};

// Existing code whose behaviour the branch changed, and the code that relies on it: what could break outside the
// diff. A list on the left, the chosen one on the right; each half scrolls on its own.
export function ImpactTab({ risksRunState, openableFilePaths, itemReviews, onRunRisks, onFileOpen }: ImpactTabProps) {
  const risksRun = risksRunState.run;
  const impacts = risksRun?.impacts ?? [];
  const [selectedImpactId, setSelectedImpactId] = useState<string>();
  const selectedImpact = impacts.find((impact) => impact.id === selectedImpactId) ?? impacts[0];
  const selectedReviewStatus = selectedImpact ? itemReviews.readStatus(impactReviewItem(selectedImpact)) : "unreviewed";
  function setSelectedReviewed(isReviewed: boolean) {
    if (selectedImpact) itemReviews.setReviewed(impactReviewItem(selectedImpact), isReviewed);
  }
  useReviewShortcut(selectedImpact ? () => setSelectedReviewed(selectedReviewStatus !== "reviewed") : undefined);

  return (
    <div className="flex h-full flex-col">
      <BranchRunHeader runState={risksRunState} firstRunLabel="Check claims and impact" onRun={onRunRisks} />
      {selectedImpact ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="shrink-0 border-border-muted max-lg:border-b lg:w-80 lg:overflow-y-auto lg:border-r">
            <ImpactList
              impacts={impacts}
              selectedImpactId={selectedImpact.id}
              readReviewStatus={(impact) => itemReviews.readStatus(impactReviewItem(impact))}
              onImpactSelect={setSelectedImpactId}
            />
          </aside>
          <div className="min-w-0 flex-1 lg:overflow-y-auto">
            <ImpactPanel
              key={selectedImpact.id}
              impact={selectedImpact}
              reviewStatus={selectedReviewStatus}
              onReviewedChange={setSelectedReviewed}
              openableFilePaths={openableFilePaths}
              onFileOpen={onFileOpen}
            />
          </div>
        </div>
      ) : (
        risksRunState.status !== "running" &&
        risksRunState.status !== "loading" && (
          <div className="max-w-2xl space-y-3 p-6 text-gray-300">
            {risksRun ? (
              <p>Claude found no existing code whose behaviour this branch changed: everything it touches is new.</p>
            ) : (
              <>
                <p>
                  Impact lists the existing code whose behaviour this branch changed (a function's return value, an API
                  response, a column, a default) and searches the codebase for the code that relies on it, marking each
                  one updated or not.
                </p>
                <p className="text-fg-muted">
                  It comes from the same run as the claims on Red flags. Claude can open files in the repository
                  (read-only) to find callers. A run is capped at $4 and its result is kept, so opening this tab again is free.
                </p>
              </>
            )}
          </div>
        )
      )}
    </div>
  );
}
