import type { KeyboardEvent } from "react";
import type { Impact } from "@reviewdesk/shared";
import { IMPACT_KIND_LABELS, SEVERITY_LABELS, SEVERITY_ORDER } from "../../reviewSignals/constants";
import { ReviewProgress, ReviewStatusMark } from "../../review/ReviewControls";
import type { ItemReviewStatus } from "../../review/reviewItems";
import { SeverityDot } from "../../reviewSignals/SeverityDot";

type ImpactListProps = {
  impacts: readonly Impact[];
  selectedImpactId: string;
  readReviewStatus: (impact: Impact) => ItemReviewStatus;
  onImpactSelect: (impactId: string) => void;
};

function impactButtonId(impactId: string) {
  return `impact-row-${impactId}`;
}

// Every existing thing the branch changed the meaning of, riskiest first, with how many of its users weren't updated.
export function ImpactList({ impacts, selectedImpactId, readReviewStatus, onImpactSelect }: ImpactListProps) {
  const reviewStatusById = new Map(impacts.map((impact) => [impact.id, readReviewStatus(impact)]));
  const reviewedCount = impacts.filter((impact) => reviewStatusById.get(impact.id) === "reviewed").length;
  const impactCountByRisk = { high: 0, medium: 0, low: 0 };
  impacts.forEach((impact) => {
    impactCountByRisk[impact.risk] += 1;
  });

  function moveSelection(keyboardEvent: KeyboardEvent) {
    if (keyboardEvent.key !== "ArrowDown" && keyboardEvent.key !== "ArrowUp") return;
    keyboardEvent.preventDefault();
    const selectedIndex = impacts.findIndex((impact) => impact.id === selectedImpactId);
    const nextImpact = impacts[selectedIndex + (keyboardEvent.key === "ArrowDown" ? 1 : -1)];
    if (!nextImpact) return;
    onImpactSelect(nextImpact.id);
    document.getElementById(impactButtonId(nextImpact.id))?.focus();
  }

  return (
    <nav aria-label="Impacts" onKeyDown={moveSelection}>
      <div className="sticky top-0 z-10 space-y-2 border-b border-border-muted bg-canvas px-3 py-3">
        <p className="text-sm font-semibold text-gray-100">
          {impacts.length} {impacts.length === 1 ? "change" : "changes"} to existing code
        </p>
        <p className="flex gap-3 text-xs text-fg-muted">
          {SEVERITY_ORDER.map((risk) => (
            <span key={risk} className="flex items-center gap-1">
              <SeverityDot severity={risk} />
              {impactCountByRisk[risk]} {SEVERITY_LABELS[risk].toLowerCase()}
            </span>
          ))}
        </p>
        <ReviewProgress reviewedCount={reviewedCount} totalCount={impacts.length} />
      </div>
      <ul className="space-y-1 px-2 py-3">
        {impacts.map((impact) => {
          const isSelected = impact.id === selectedImpactId;
          const reviewStatus = reviewStatusById.get(impact.id) ?? "unreviewed";
          const notUpdatedCount = impact.dependents.filter((dependent) => dependent.handling === "not-updated").length;
          return (
            <li key={impact.id}>
              <button
                type="button"
                id={impactButtonId(impact.id)}
                onClick={() => onImpactSelect(impact.id)}
                aria-current={isSelected ? "true" : undefined}
                className={`flex w-full gap-2.5 rounded-md px-2.5 py-2 text-left ${isSelected ? "bg-selected" : "hover:bg-canvas-subtle"}`}
              >
                <SeverityDot severity={impact.risk} className="mt-1.5" />
                <span className="min-w-0 flex-1">
                  <span
                    className={`line-clamp-2 text-sm leading-5 ${
                      isSelected ? "font-medium text-gray-50" : reviewStatus === "reviewed" ? "text-gray-500" : "text-gray-300"
                    }`}
                  >
                    {impact.title}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-500">
                    {IMPACT_KIND_LABELS[impact.kind]}
                    <span className="tabular-nums">
                      · {impact.dependents.length} {impact.dependents.length === 1 ? "user" : "users"}
                    </span>
                    {notUpdatedCount > 0 && <span className="ml-auto text-[#ff7b72] tabular-nums">{notUpdatedCount} not updated</span>}
                  </span>
                </span>
                <ReviewStatusMark status={reviewStatus} className="mt-0.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
