import type {
  DecisionEdgeType,
  DecisionRisk,
  DecisionSource,
} from "@reviewdesk/shared";

export const DECISION_NODE_WIDTH = 200;
export const DECISION_NODE_HEIGHT = 56;
export const DECISION_COLUMN_GAP = 70;
export const DECISION_ROW_GAP = 16;
export const LANE_LABEL_WIDTH = 130;
export const LANE_PADDING = 20;
// Unconnected decisions wrap into rows at least this wide, so a lane of loose decisions isn't one tall stack.
export const MINIMUM_LOOSE_DECISION_COLUMNS = 4;

export const DECISION_RISKS: readonly DecisionRisk[] = [
  "high",
  "medium",
  "low",
];
export const DECISION_SOURCES: readonly DecisionSource[] = [
  "log",
  "transcript",
  "inferred",
];

export const DECISION_RISK_LABELS: Record<DecisionRisk, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};

// Red, amber, gray as PLAN.md asks: the fill carries risk, the border style carries the source.
export const DECISION_RISK_CLASS_NAMES: Record<DecisionRisk, string> = {
  high: "bg-red-950/60 border-red-500 text-red-100",
  medium: "bg-amber-950/60 border-amber-500 text-amber-100",
  low: "bg-gray-800 border-gray-500 text-gray-100",
};

export const DECISION_RISK_DOT_CLASS_NAMES: Record<DecisionRisk, string> = {
  high: "bg-red-500",
  medium: "bg-amber-500",
  low: "bg-gray-500",
};

export const DECISION_SOURCE_BORDER_CLASS_NAMES: Record<
  DecisionSource,
  string
> = {
  log: "border-solid",
  transcript: "border-dotted",
  inferred: "border-dashed",
};

export const DECISION_SOURCE_LABELS: Record<DecisionSource, string> = {
  log: "Decision log",
  transcript: "Session transcript",
  inferred: "Inferred from the diff",
};

export const DECISION_SOURCE_SHORT_LABELS: Record<DecisionSource, string> = {
  log: "logged",
  transcript: "transcript",
  inferred: "inferred",
};

export const DECISION_EDGE_TYPE_LABELS: Record<DecisionEdgeType, string> = {
  led_to: "led to",
  depends_on: "depends on",
  conflicts_with: "conflicts with",
};

export const DECISION_EDGE_STYLES: Record<
  DecisionEdgeType,
  { stroke: string; strokeDasharray?: string }
> = {
  led_to: { stroke: "#9ca3af" },
  depends_on: { stroke: "#9ca3af", strokeDasharray: "6 4" },
  conflicts_with: { stroke: "#f87171", strokeDasharray: "2 3" },
};

// The instruction PLAN.md asks to put in the reviewed repository's CLAUDE.md, so the coding agent writes the log.
export const DECISION_LOG_INSTRUCTION = `For every non-trivial choice (library, data model, API shape, security approach, tradeoff), append one JSON line to \`.ai/decisions.jsonl\`:
\`{"id","title","question","chosen","alternatives":[...],"reason","files":[...],"risk":"low|medium|high","timestamp"}\``;
