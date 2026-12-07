import { TRIAGE_FILTERS } from "./constants";
import type { TriageFilterId } from "./types";

type TriageFilterChipsProps = {
  selectedFilterId: TriageFilterId;
  fileCountByFilterId: Record<TriageFilterId, number>;
  onFilterSelect: (filterId: TriageFilterId) => void;
};

export function TriageFilterChips({ selectedFilterId, fileCountByFilterId, onFilterSelect }: TriageFilterChipsProps) {
  return (
    <div className="flex gap-2">
      {TRIAGE_FILTERS.map((triageFilter) => {
        const isSelected = triageFilter.id === selectedFilterId;
        return (
          <button
            key={triageFilter.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onFilterSelect(triageFilter.id)}
            className={`rounded-full border px-3 py-0.5 text-sm ${
              isSelected
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-gray-700 bg-gray-900 text-gray-300 hover:bg-gray-800"
            }`}
          >
            {triageFilter.label} <span className={isSelected ? "text-blue-100" : "text-gray-500"}>{fileCountByFilterId[triageFilter.id]}</span>
          </button>
        );
      })}
    </div>
  );
}
