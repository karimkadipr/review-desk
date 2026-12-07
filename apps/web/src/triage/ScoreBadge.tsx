import { SCORE_TIER_STYLES } from "./constants";
import { findScoreTier } from "./findScoreTier";

type ScoreBadgeProps = {
  score: number | null;
  title?: string;
};

export function ScoreBadge({ score, title }: ScoreBadgeProps) {
  const scoreTierStyle = SCORE_TIER_STYLES[findScoreTier(score)];
  return (
    <span
      title={title ?? scoreTierStyle.label}
      className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-bold ${scoreTierStyle.badgeClassName}`}
    >
      {score ?? "–"}
    </span>
  );
}
