import type {
  DecisionRisk,
  DecisionSource,
  DecisionSourceSummary,
  DecisionsRunResponse,
} from "@reviewdesk/shared";

export type DecisionsRunStatus = "idle" | "running" | "completed" | "failed";

export type DecisionsRunState = {
  status: DecisionsRunStatus;
  sourceSummary: DecisionSourceSummary | undefined;
  completedDecisionsRun: DecisionsRunResponse | undefined;
  errorMessage: string | undefined;
};

export type DecisionsView = "map" | "timeline";

// An empty set means "no filter" for that field.
export type DecisionFilters = {
  risks: ReadonlySet<DecisionRisk>;
  areas: ReadonlySet<string>;
  sources: ReadonlySet<DecisionSource>;
};

export type PositionedDecision = {
  decisionId: string;
  x: number;
  y: number;
};

export type PositionedLane = {
  area: string;
  y: number;
  height: number;
};

export type DecisionMapLayout = {
  positionedDecisions: PositionedDecision[];
  positionedLanes: PositionedLane[];
  width: number;
};
