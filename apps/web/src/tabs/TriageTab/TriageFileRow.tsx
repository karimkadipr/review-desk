import { useState } from "react";
import type { TriagedFile } from "@reviewdesk/shared";
import { FilePathLabel } from "../../files/FilePathLabel";
import { ReviewedCheckbox } from "../../review/ReviewedCheckbox";
import { ScoreBadge } from "../../triage/ScoreBadge";

type TriageFileRowProps = {
  triagedFile: TriagedFile;
  isSelected: boolean;
  isReviewed: boolean;
  onFileOpen: (filePath: string) => void;
  onReviewedChange: (filePath: string, isReviewed: boolean) => void;
};

export function TriageFileRow({
  triagedFile,
  isSelected,
  isReviewed,
  onFileOpen,
  onReviewedChange,
}: TriageFileRowProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <li className={`border-b border-gray-800 ${isSelected ? "bg-blue-950/50" : ""}`}>
      <div className="flex items-start gap-2 px-4 py-2">
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? "Hide details" : "Show details"}
          onClick={() => setIsExpanded(!isExpanded)}
          className="mt-0.5 w-4 shrink-0 text-xs text-gray-500 hover:text-gray-200"
        >
          {isExpanded ? "▾" : "▸"}
        </button>
        <ScoreBadge score={triagedFile.score} />
        <button
          type="button"
          onClick={() => onFileOpen(triagedFile.path)}
          className={`min-w-0 flex-1 text-left hover:underline ${isReviewed ? "opacity-50" : ""}`}
          title={`Open the diff of ${triagedFile.path}`}
        >
          <span className="flex items-baseline gap-2">
            <FilePathLabel filePath={triagedFile.path} fileNameClassName="font-medium text-gray-100" className="text-sm" />
            <span className="shrink-0 rounded bg-gray-800 px-1.5 text-xs text-gray-400">{triagedFile.category}</span>
          </span>
          <span className={`block text-sm text-gray-400 ${isExpanded ? "" : "truncate"}`}>{triagedFile.reason}</span>
        </button>
        <ReviewedCheckbox
          isReviewed={isReviewed}
          onReviewedChange={(isNowReviewed) => onReviewedChange(triagedFile.path, isNowReviewed)}
        />
      </div>
      {isExpanded && <TriageFileDetails triagedFile={triagedFile} />}
    </li>
  );
}

function TriageFileDetails({ triagedFile }: { triagedFile: TriagedFile }) {
  return (
    <div className="space-y-2 pb-3 pl-[72px] pr-4 text-sm text-gray-300">
      {triagedFile.summary && (
        <p>
          <span className="font-medium text-gray-100">What changed: </span>
          {triagedFile.summary}
        </p>
      )}
      {triagedFile.watchFor.length > 0 && (
        <div>
          <p className="font-medium text-gray-100">Watch for</p>
          <ul className="list-disc pl-5">
            {triagedFile.watchFor.map((watchForItem) => (
              <li key={watchForItem}>{watchForItem}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-gray-400">
        Confidence: {triagedFile.confidence}
        {triagedFile.isRaisedToRuleFloor && " · Raised to the always_high floor by .review-tiers.yml"}
      </p>
    </div>
  );
}
