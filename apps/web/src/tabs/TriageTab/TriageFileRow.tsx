import { useState } from "react";
import type { StagingState, TriagedFile } from "@reviewdesk/shared";
import { FilePathLabel } from "../../files/FilePathLabel";
import { StageButton } from "../../staging/StageButton";
import { ScoreBadge } from "../../triage/ScoreBadge";

type TriageFileRowProps = {
  triagedFile: TriagedFile;
  isSelected: boolean;
  stagingState: StagingState;
  isStagingPending: boolean;
  onFileOpen: (filePath: string) => void;
  onStagedChange: (filePath: string, isStaged: boolean) => void;
};

export function TriageFileRow({
  triagedFile,
  isSelected,
  stagingState,
  isStagingPending,
  onFileOpen,
  onStagedChange,
}: TriageFileRowProps) {
  const isReviewed = stagingState === "staged";
  const [isExpanded, setIsExpanded] = useState(false);
  return (
    <li className={`group border-b border-border-muted last:border-b-0 ${isSelected ? "bg-selected" : "hover:bg-canvas-subtle"}`}>
      <div className="flex items-start gap-3 px-4 py-2.5">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? "Hide details" : "Show details"}
          onClick={() => setIsExpanded(!isExpanded)}
          className="mt-0.5 w-3 shrink-0 text-xs text-gray-600 hover:text-gray-200"
        >
          {isExpanded ? "▾" : "▸"}
        </button>
        <ScoreBadge score={triagedFile.score} />
        <button
          type="button"
          onClick={() => onFileOpen(triagedFile.path)}
          className={`min-w-0 flex-1 text-left ${isReviewed ? "opacity-50" : ""}`}
          title={`Open the diff of ${triagedFile.path}`}
        >
          <FilePathLabel
            filePath={triagedFile.path}
            fileNameClassName="font-medium text-gray-100 group-hover:underline"
            className="text-sm"
          />
          <span className={`mt-0.5 block text-sm text-fg-muted ${isExpanded ? "" : "truncate"}`}>{triagedFile.reason}</span>
        </button>
        <StageButton
          stagingState={stagingState}
          isPending={isStagingPending}
          onStagedChange={(isStaged) => onStagedChange(triagedFile.path, isStaged)}
        />
      </div>
      {isExpanded && <TriageFileDetails triagedFile={triagedFile} />}
    </li>
  );
}

function TriageFileDetails({ triagedFile }: { triagedFile: TriagedFile }) {
  return (
    <div className="space-y-2 pr-4 pb-3 pl-[76px] text-sm text-gray-300">
      {triagedFile.summary && (
        <p>
          {triagedFile.summary}
        </p>
      )}
      {triagedFile.watchFor.length > 0 && (
        <div>
          <p className="font-medium text-gray-100">Check while reading</p>
          <ul className="list-disc pl-5">
            {triagedFile.watchFor.map((watchForItem) => (
              <li key={watchForItem}>{watchForItem}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-fg-muted">
        {triagedFile.category} · {triagedFile.confidence} confidence
        {triagedFile.isRaisedToRuleFloor && " · raised by .review-tiers.yml"}
      </p>
    </div>
  );
}
