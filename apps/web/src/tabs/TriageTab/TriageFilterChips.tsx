import { SCORE_TIER_STYLES } from "../../triage/constants";
import { TRIAGE_FILTERS } from "./constants";
import type { TriageFilterId } from "./types";

type TriageFilterChipsProps = {
  selectedFilterId: TriageFilterId;
  fileCountByFilterId: Record<TriageFilterId, number>;
  onFilterSelect: (filterId: TriageFilterId) => void;
};

export function TriageFilterChips({ selectedFilterId, fileCountByFilterId, onFilterSelect }: TriageFilterChipsProps) {
  return (
    <div className="flex flex-wrap gap-4">
      {TRIAGE_FILTERS.map((triageFilter) => {
        const isSelected = triageFilter.id === selectedFilterId;
        return (
          <button
            key={triageFilter.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onFilterSelect(triageFilter.id)}
            className={`text-sm ${isSelected ? "font-semibold text-gray-100" : "text-fg-muted hover:text-gray-100"}`}
          >
            {triageFilter.label}{" "}
            <span
              className={`ml-0.5 text-xs tabular-nums ${
                triageFilter.id === "all" ? "text-fg-muted" : SCORE_TIER_STYLES[triageFilter.id].counterClassName
              }`}
            >
              {fileCountByFilterId[triageFilter.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
