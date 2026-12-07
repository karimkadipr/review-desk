import type { DecisionRisk, DecisionSource } from "@reviewdesk/shared";
import {
  DECISION_RISKS,
  DECISION_SOURCE_SHORT_LABELS,
  DECISION_SOURCES,
} from "../../decisions/constants";
import { toggleSetValue } from "../../decisions/filterDecisions";
import type { DecisionFilters, DecisionsView } from "../../decisions/types";

type DecisionFilterBarProps = {
  decisionsView: DecisionsView;
  onDecisionsViewChange: (decisionsView: DecisionsView) => void;
  decisionFilters: DecisionFilters;
  onDecisionFiltersChange: (decisionFilters: DecisionFilters) => void;
  areas: readonly string[];
  shownDecisionCount: number;
  totalDecisionCount: number;
};

function FilterChip({
  label,
  isPressed,
  onToggle,
}: {
  label: string;
  isPressed: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isPressed}
      onClick={onToggle}
      className={`rounded-full border px-2.5 py-0.5 text-xs ${
        isPressed
          ? "border-blue-600 bg-blue-600 text-white"
          : "border-gray-700 bg-gray-900 text-gray-300 hover:bg-gray-800"
      }`}
    >
      {label}
    </button>
  );
}

export function DecisionFilterBar({
  decisionsView,
  onDecisionsViewChange,
  decisionFilters,
  onDecisionFiltersChange,
  areas,
  shownDecisionCount,
  totalDecisionCount,
}: DecisionFilterBarProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-gray-800 px-4 py-2">
      <div
        className="flex overflow-hidden rounded border border-gray-700 text-sm"
        role="group"
        aria-label="View"
      >
        {(["map", "timeline"] as const).map((viewOption) => (
          <button
            key={viewOption}
            type="button"
            aria-pressed={decisionsView === viewOption}
            onClick={() => onDecisionsViewChange(viewOption)}
            className={`px-3 py-0.5 ${decisionsView === viewOption ? "bg-blue-600 text-white" : "bg-gray-900 text-gray-300 hover:bg-gray-800"}`}
          >
            {viewOption === "map" ? "Map" : "Timeline"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-gray-400">Risk</span>
        {DECISION_RISKS.map((decisionRisk: DecisionRisk) => (
          <FilterChip
            key={decisionRisk}
            label={decisionRisk}
            isPressed={decisionFilters.risks.has(decisionRisk)}
            onToggle={() =>
              onDecisionFiltersChange({
                ...decisionFilters,
                risks: toggleSetValue(decisionFilters.risks, decisionRisk),
              })
            }
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-gray-400">Source</span>
        {DECISION_SOURCES.map((decisionSource: DecisionSource) => (
          <FilterChip
            key={decisionSource}
            label={DECISION_SOURCE_SHORT_LABELS[decisionSource]}
            isPressed={decisionFilters.sources.has(decisionSource)}
            onToggle={() =>
              onDecisionFiltersChange({
                ...decisionFilters,
                sources: toggleSetValue(
                  decisionFilters.sources,
                  decisionSource,
                ),
              })
            }
          />
        ))}
      </div>
      {areas.length > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-xs text-gray-400">Area</span>
          {areas.map((area) => (
            <FilterChip
              key={area}
              label={area}
              isPressed={decisionFilters.areas.has(area)}
              onToggle={() =>
                onDecisionFiltersChange({
                  ...decisionFilters,
                  areas: toggleSetValue(decisionFilters.areas, area),
                })
              }
            />
          ))}
        </div>
      )}
      {shownDecisionCount < totalDecisionCount && (
        <span className="text-xs text-gray-400">
          Showing {shownDecisionCount} of {totalDecisionCount}
        </span>
      )}
    </div>
  );
}
