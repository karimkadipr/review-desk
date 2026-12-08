import type { BranchChangeStatus, DecisionRisk, DecisionSource, FeaturePartKind, FlowDirection, FlowStepLayer } from "@reviewdesk/shared";

export const DECISION_RISK_LABELS: Record<DecisionRisk, { label: string; className: string }> = {
  high: { label: "High risk", className: "border-danger-fg/70 bg-danger-fg/20 text-[#ffa198]" },
  medium: { label: "Medium risk", className: "border-attention-fg/70 bg-attention-fg/15 text-[#e3b341]" },
  low: { label: "Low risk", className: "border-border-default text-fg-muted" },
};

export const DECISION_SOURCE_LABELS: Record<DecisionSource, string> = {
  log: "From the decision log",
  transcript: "From your Claude Code sessions",
  inferred: "Read from the code",
};

export const BRANCH_CHANGE_STATUS_STYLES: Record<BranchChangeStatus, { label: string; className: string }> = {
  new: { label: "New", className: "border-success-fg/60 bg-success-fg/15 text-[#56d364]" },
  changed: { label: "Changed", className: "border-attention-fg/60 bg-attention-fg/15 text-[#e3b341]" },
  unchanged: { label: "Existing", className: "border-border-default text-fg-muted" },
};

export const FEATURE_PART_KIND_LABELS: Record<FeaturePartKind, string> = {
  table: "Table",
  query: "Query",
  endpoint: "Endpoint",
  page: "Page",
  component: "Component",
  service: "Service",
  job: "Job",
  config: "Config",
  other: "Other",
};

export const FLOW_STEP_LAYER_LABELS: Record<FlowStepLayer, string> = {
  client: "Client",
  api: "API",
  server: "Server",
  database: "Database",
  queue: "Queue",
  external: "External",
  other: "Other",
};

export const FLOW_DIRECTION_LABELS: Record<FlowDirection, string> = {
  write: "Writes data",
  read: "Reads data",
  "read-write": "Reads and writes",
  background: "Background",
};

// The instruction to put in the reviewed repository's CLAUDE.md, so the coding agent writes the decision log.
export const DECISION_LOG_INSTRUCTION = `For every non-trivial choice (library, data model, API shape, security approach, tradeoff), append one JSON line to \`.ai/decisions.jsonl\`:
\`{"id","title","question","chosen","alternatives":[...],"reason","files":[...],"risk":"low|medium|high","timestamp"}\``;

// Risk as a colour on its own, for edges and bars.
export const DECISION_RISK_COLORS: Record<DecisionRisk, string> = {
  high: "#f85149",
  medium: "#d29922",
  low: "#656c76",
};
