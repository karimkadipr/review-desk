import type { TriagedFile } from "@reviewdesk/shared";
import { SCORE_TIER_STYLES } from "./constants";
import { findScoreTier } from "./findScoreTier";
import { ScoreBadge } from "./ScoreBadge";

type TriageReasoningProps = {
  triagedFile: TriagedFile | undefined;
  hasTriageRun: boolean;
};

// Shown above a diff: why this file got its score, so the reader knows what to look for before reading it.
export function TriageReasoning({
  triagedFile,
  hasTriageRun,
}: TriageReasoningProps) {
  if (!triagedFile) {
    return (
      <p className="border-b border-gray-800 px-4 py-2 text-sm text-gray-500">
        {hasTriageRun
          ? "This file changed after the last triage run: run Triage again to score it."
          : "Run Triage to see how carefully this file needs reading, and why."}
      </p>
    );
  }

  const scoreTierLabel =
    SCORE_TIER_STYLES[findScoreTier(triagedFile.score)].label;
  return (
    <div className="space-y-2 border-b border-gray-800 bg-gray-900 px-4 py-3 text-sm text-gray-300">
      <div className="flex items-start gap-2">
        <ScoreBadge score={triagedFile.score} />
        <div className="min-w-0">
          <p className="text-gray-100">
            <span className="font-semibold">{scoreTierLabel}</span>
            <span className="text-gray-500"> · {triagedFile.category} · </span>
            {triagedFile.reason}
          </p>
          {triagedFile.summary && (
            <p className="mt-1">
              <span className="font-medium text-gray-100">What changed: </span>
              {triagedFile.summary}
            </p>
          )}
        </div>
      </div>
      {triagedFile.watchFor.length > 0 && (
        <div className="pl-8">
          <p className="font-medium text-gray-100">Watch for</p>
          <ul className="list-disc pl-5">
            {triagedFile.watchFor.map((watchForItem) => (
              <li key={watchForItem}>{watchForItem}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="pl-8 text-xs text-gray-500">
        Confidence: {triagedFile.confidence}
        {triagedFile.isRaisedToRuleFloor &&
          " · Raised to the always_high floor by .review-tiers.yml"}
      </p>
    </div>
  );
}
