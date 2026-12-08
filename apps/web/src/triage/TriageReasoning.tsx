import type { ReactNode } from "react";
import type { IntentMatch, TriagedFile } from "@reviewdesk/shared";
import { AlertIcon, CheckCircleIcon, QuestionIcon } from "../ui/icons";
import { SCORE_TIER_STYLES } from "./constants";
import { findScoreTier } from "./findScoreTier";
import { ScoreBadge } from "./ScoreBadge";

const INTENT_MATCH_STYLES: Record<IntentMatch, { label: string; icon: ReactNode; labelClassName: string }> = {
  matches: {
    label: "Matches what you asked",
    icon: <CheckCircleIcon className="text-success-fg" />,
    labelClassName: "text-gray-100",
  },
  "beyond-request": {
    label: "Goes beyond what you asked",
    icon: <AlertIcon className="text-attention-fg" />,
    labelClassName: "text-attention-fg",
  },
  unclear: {
    label: "Can't tell if this was asked for",
    icon: <QuestionIcon className="text-fg-muted" />,
    labelClassName: "text-gray-100",
  },
};

type TriageReasoningProps = {
  triagedFile: TriagedFile | undefined;
  hasTriageRun: boolean;
};

// Why this file got its score, so the reader knows what to look for before reading the diff. A section of the
// review notes box above the diff.
export function TriageReasoning({ triagedFile, hasTriageRun }: TriageReasoningProps) {
  if (!triagedFile) {
    return (
      <p className="px-4 py-2.5 text-fg-muted">
        {hasTriageRun
          ? "This file changed after the last triage run. Run triage again to score it."
          : "Not triaged yet. Run triage to see how carefully this file needs reading."}
      </p>
    );
  }

  const scoreTierStyle = SCORE_TIER_STYLES[findScoreTier(triagedFile.score)];
  const intentMatchStyle = triagedFile.intentMatch && INTENT_MATCH_STYLES[triagedFile.intentMatch];
  return (
    <section>
      <header
        className={`flex items-center gap-2 border-b border-l-[3px] border-b-border-muted px-4 py-2 ${scoreTierStyle.edgeClassName} ${scoreTierStyle.tintClassName || "bg-canvas-subtle"}`}
      >
        <ScoreBadge score={triagedFile.score} />
        <span className={`font-semibold ${scoreTierStyle.labelClassName}`}>{scoreTierStyle.label}</span>
        <span className="text-fg-muted">{triagedFile.category}</span>
        <span className="ml-auto text-xs text-fg-muted">
          {triagedFile.confidence} confidence
          {triagedFile.isRaisedToRuleFloor && " · raised by .review-tiers.yml"}
        </span>
      </header>
      <div className="space-y-3 px-4 py-3 leading-6">
        <p className="text-gray-100">{triagedFile.reason}</p>
        {triagedFile.summary && <p className="text-gray-300">{triagedFile.summary}</p>}
        {intentMatchStyle && (
          <p className="flex items-start gap-2">
            <span className="mt-1">{intentMatchStyle.icon}</span>
            <span>
              <span className={`font-semibold ${intentMatchStyle.labelClassName}`}>{intentMatchStyle.label}</span>
              {triagedFile.intentNote && <span className="text-gray-300">. {triagedFile.intentNote}</span>}
            </span>
          </p>
        )}
        {triagedFile.watchFor.length > 0 && (
          <div>
            <p className="mb-1 font-semibold text-gray-100">Check while reading</p>
            <ul className="list-disc space-y-0.5 pl-5 text-gray-300 marker:text-gray-600">
              {triagedFile.watchFor.map((watchForItem) => (
                <li key={watchForItem}>{watchForItem}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
