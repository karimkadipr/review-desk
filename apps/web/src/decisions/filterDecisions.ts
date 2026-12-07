import type { Decision } from "@reviewdesk/shared";
import type { DecisionFilters } from "./types";

export const EMPTY_DECISION_FILTERS: DecisionFilters = {
  risks: new Set(),
  areas: new Set(),
  sources: new Set(),
};

export function filterDecisions(
  decisions: readonly Decision[],
  decisionFilters: DecisionFilters,
) {
  return decisions.filter(
    (decision) =>
      (decisionFilters.risks.size === 0 ||
        decisionFilters.risks.has(decision.risk)) &&
      (decisionFilters.areas.size === 0 ||
        decisionFilters.areas.has(decision.area)) &&
      (decisionFilters.sources.size === 0 ||
        decisionFilters.sources.has(decision.source)),
  );
}

export function toggleSetValue<Value>(
  values: ReadonlySet<Value>,
  value: Value,
) {
  const toggledValues = new Set(values);
  if (toggledValues.has(value)) toggledValues.delete(value);
  else toggledValues.add(value);
  return toggledValues;
}

// Lanes and filter chips in one stable order: biggest area first, then by name.
export function listDecisionAreas(decisions: readonly Decision[]) {
  const decisionCountByArea = new Map<string, number>();
  decisions.forEach((decision) =>
    decisionCountByArea.set(
      decision.area,
      (decisionCountByArea.get(decision.area) ?? 0) + 1,
    ),
  );
  return [...decisionCountByArea.entries()]
    .sort(
      ([firstArea, firstCount], [secondArea, secondCount]) =>
        secondCount - firstCount || firstArea.localeCompare(secondArea),
    )
    .map(([area]) => area);
}

// Timeline order: dated decisions by time; undated ones (inferred from the diff) keep their order at the end.
export function sortDecisionsByTime(decisions: readonly Decision[]) {
  const datedDecisions = decisions
    .filter(
      (decision) =>
        decision.timestamp !== null &&
        !Number.isNaN(Date.parse(decision.timestamp)),
    )
    .sort(
      (first, second) =>
        Date.parse(first.timestamp ?? "") - Date.parse(second.timestamp ?? ""),
    );
  const datedIds = new Set(datedDecisions.map((decision) => decision.id));
  return {
    datedDecisions,
    undatedDecisions: decisions.filter(
      (decision) => !datedIds.has(decision.id),
    ),
  };
}
