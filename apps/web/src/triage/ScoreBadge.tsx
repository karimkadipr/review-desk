import { SCORE_TIER_STYLES } from "./constants";
import { findScoreTier } from "./findScoreTier";

type ScoreBadgeProps = {
  score: number | null;
  title?: string;
};

// A GitHub-style label with the number: filled red for must-read, amber for skim, grey otherwise.
export function ScoreBadge({ score, title }: ScoreBadgeProps) {
  const scoreTierStyle = SCORE_TIER_STYLES[findScoreTier(score)];
  return (
    <span
      title={title ?? `Risk ${score ?? "unknown"} of 10 · ${scoreTierStyle.label}`}
      className={`inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-full border px-1.5 text-xs font-medium tabular-nums ${scoreTierStyle.badgeClassName}`}
    >
      {score ?? "–"}
    </span>
  );
}
