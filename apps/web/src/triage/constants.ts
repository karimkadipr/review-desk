import type { ScoreTier } from "./types";

type ScoreTierStyle = {
  label: string;
  // The score pill: the tier's colour on the number only.
  badgeClassName: string;
  // A wash over a row or header; empty for every tier now, kept so callers need no special case.
  tintClassName: string;
  // A stronger wash for hover, on rows that have a tint.
  hoverTintClassName: string;
  // A coloured edge on the left of a row.
  edgeClassName: string;
  labelClassName: string;
  counterClassName: string;
};

// Colour is kept for the score number of the files that ask for attention: red for must-read, amber for skim. Rows
// carry no wash or edge, so a list of files stays calm and the numbers are what the eye finds.
export const SCORE_TIER_STYLES: Record<ScoreTier, ScoreTierStyle> = {
  "must-read": {
    label: "Must read",
    badgeClassName: "border-danger-fg/50 text-[#ff7b72]",
    tintClassName: "",
    hoverTintClassName: "hover:bg-canvas-subtle",
    edgeClassName: "border-l-transparent",
    labelClassName: "text-[#ff7b72]",
    counterClassName: "text-[#ff7b72]",
  },
  skim: {
    label: "Skim",
    badgeClassName: "border-attention-fg/50 text-[#e3b341]",
    tintClassName: "",
    hoverTintClassName: "hover:bg-canvas-subtle",
    edgeClassName: "border-l-transparent",
    labelClassName: "text-[#e3b341]",
    counterClassName: "text-[#e3b341]",
  },
  skip: {
    label: "Skip",
    badgeClassName: "border-border-muted text-fg-muted",
    tintClassName: "",
    hoverTintClassName: "hover:bg-canvas-subtle",
    edgeClassName: "border-l-transparent",
    labelClassName: "text-gray-100",
    counterClassName: "text-fg-muted",
  },
  unscored: {
    label: "Unscored",
    badgeClassName: "border-dashed border-border-default text-fg-muted",
    tintClassName: "",
    hoverTintClassName: "hover:bg-canvas-subtle",
    edgeClassName: "border-l-transparent",
    labelClassName: "text-gray-100",
    counterClassName: "text-fg-muted",
  },
};
