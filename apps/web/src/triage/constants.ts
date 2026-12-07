import type { ScoreTier } from "./types";

type ScoreTierStyle = {
  label: string;
  badgeClassName: string;
};

export const SCORE_TIER_STYLES: Record<ScoreTier, ScoreTierStyle> = {
  "must-read": { label: "Must read", badgeClassName: "bg-red-600 text-white" },
  skim: { label: "Skim", badgeClassName: "bg-amber-400 text-amber-950" },
  skip: { label: "Skip", badgeClassName: "bg-gray-700 text-gray-200" },
  unscored: { label: "Unscored", badgeClassName: "border border-dashed border-gray-600 text-gray-500" },
};
