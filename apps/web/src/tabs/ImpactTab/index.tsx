import { useState } from "react";
import type { RisksRunResponse } from "@reviewdesk/shared";
import type { BranchRunState } from "../../api/useBranchRun";
import { BranchRunHeader } from "../../bigPicture/BranchRunHeader";
import { ImpactList } from "./ImpactList";
import { ImpactPanel } from "./ImpactPanel";

type ImpactTabProps = {
  risksRunState: BranchRunState<RisksRunResponse>;
  openableFilePaths: ReadonlySet<string>;
  onRunRisks: () => void;
  onFileOpen: (filePath: string) => void;
};

// Existing code whose behaviour the branch changed, and the code that relies on it: what could break outside the
// diff. A list on the left, the chosen one on the right; each half scrolls on its own.
export function ImpactTab({ risksRunState, openableFilePaths, onRunRisks, onFileOpen }: ImpactTabProps) {
  const risksRun = risksRunState.run;
  const impacts = risksRun?.impacts ?? [];
  const [selectedImpactId, setSelectedImpactId] = useState<string>();
  const selectedImpact = impacts.find((impact) => impact.id === selectedImpactId) ?? impacts[0];

  return (
    <div className="flex h-full flex-col">
      <BranchRunHeader runState={risksRunState} firstRunLabel="Check claims and impact" onRun={onRunRisks} />
      {selectedImpact ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="shrink-0 border-border-muted max-lg:border-b lg:w-80 lg:overflow-y-auto lg:border-r">
            <ImpactList impacts={impacts} selectedImpactId={selectedImpact.id} onImpactSelect={setSelectedImpactId} />
          </aside>
          <div className="min-w-0 flex-1 lg:overflow-y-auto">
            <ImpactPanel key={selectedImpact.id} impact={selectedImpact} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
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
