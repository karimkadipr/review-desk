import type { KeyboardEvent } from "react";
import type { Decision, DecisionRisk } from "@reviewdesk/shared";
import { DECISION_RISK_COLORS } from "../../bigPicture/constants";
import { PRODUCED_ARTIFACT_KIND_STYLES } from "../../bigPicture/visualStyles";
import { ReviewProgress, ReviewStatusMark } from "../../review/ReviewControls";
import type { ItemReviewStatus } from "../../review/reviewItems";
import { CheckIcon, XIcon } from "../../ui/icons";

type DecisionListProps = {
  decisionGroups: readonly { area: string; items: readonly Decision[] }[];
  selectedDecisionId: string;
  readReviewStatus: (decision: Decision) => ItemReviewStatus;
  onDecisionSelect: (decisionId: string) => void;
};

const RISK_ORDER: readonly DecisionRisk[] = ["high", "medium", "low"];

function decisionButtonId(decisionId: string) {
  return `decision-row-${decisionId}`;
}

// Every decision of the branch in one column, grouped by feature: a risk bar on top, then one row per decision with
// its risk as a coloured edge and small marks for what it produced and how many options it beat. Arrow keys move.
export function DecisionList({ decisionGroups, selectedDecisionId, readReviewStatus, onDecisionSelect }: DecisionListProps) {
  const decisions = decisionGroups.flatMap(({ items }) => items);
  const reviewStatusById = new Map(decisions.map((decision) => [decision.id, readReviewStatus(decision)]));
  const countReviewed = (someDecisions: readonly Decision[]) =>
    someDecisions.filter((decision) => reviewStatusById.get(decision.id) === "reviewed").length;
  const decisionCountByRisk = { high: 0, medium: 0, low: 0 };
  decisions.forEach((decision) => {
    decisionCountByRisk[decision.risk] += 1;
  });

  function moveSelection(keyboardEvent: KeyboardEvent) {
    if (keyboardEvent.key !== "ArrowDown" && keyboardEvent.key !== "ArrowUp") return;
    keyboardEvent.preventDefault();
    const selectedIndex = decisions.findIndex((decision) => decision.id === selectedDecisionId);
    const nextDecision = decisions[selectedIndex + (keyboardEvent.key === "ArrowDown" ? 1 : -1)];
    if (!nextDecision) return;
    onDecisionSelect(nextDecision.id);
    document.getElementById(decisionButtonId(nextDecision.id))?.focus();
  }

  return (
    <nav aria-label="Decisions" onKeyDown={moveSelection}>
      <div className="sticky top-0 z-10 space-y-2 border-b border-border-muted bg-canvas px-3 py-3">
        <p className="text-sm font-semibold text-gray-100">
          {decisions.length} {decisions.length === 1 ? "decision" : "decisions"}
        </p>
        <span className="flex h-2 overflow-hidden rounded-full bg-gray-800">
          {RISK_ORDER.map((risk) => (
            <span
              key={risk}
              style={{ width: `${(decisionCountByRisk[risk] / Math.max(decisions.length, 1)) * 100}%`, backgroundColor: DECISION_RISK_COLORS[risk] }}
            />
          ))}
        </span>
        <p className="flex gap-3 text-xs text-fg-muted">
          {RISK_ORDER.map((risk) => (
            <span key={risk} className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: DECISION_RISK_COLORS[risk] }} />
              {decisionCountByRisk[risk]} {risk}
            </span>
          ))}
        </p>
        <ReviewProgress reviewedCount={countReviewed(decisions)} totalCount={decisions.length} />
      </div>

      {decisionGroups.map(({ area, items }) => {
        const highRiskCount = items.filter((decision) => decision.risk === "high").length;
        const reviewedCount = countReviewed(items);
        const isAreaReviewed = reviewedCount === items.length;
        return (
          // Each area is its own block: a header band, then its decisions hung off a guide line, so it reads which
          // decisions belong to which part of the feature.
          <section key={area} aria-label={area} className="border-b border-border-muted pb-2">
            <h3 className="flex items-center gap-2 bg-canvas-subtle px-3 py-2 text-[13px] font-semibold text-gray-100">
              <span className="truncate" title={area}>
                {area}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-2 text-xs font-normal">
                {highRiskCount > 0 && (
                  <span className="flex items-center gap-1 text-[#ff7b72]" title={`${highRiskCount} high risk`}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: DECISION_RISK_COLORS.high }} />
                    {highRiskCount}
                  </span>
                )}
                <span
                  title={`${reviewedCount} of ${items.length} reviewed`}
                  className={`flex items-center gap-1 rounded-full px-1.5 py-px font-medium tabular-nums ${
                    isAreaReviewed ? "bg-success-fg/15 text-success-fg" : "bg-neutral-muted text-gray-100"
                  }`}
                >
                  {isAreaReviewed ? <CheckIcon size={10} strokeWidth={2.5} /> : reviewedCount > 0 && <span className="text-fg-muted">{reviewedCount}/</span>}
                  {items.length}
                </span>
              </span>
            </h3>
            <ul className="mt-1.5 mr-2 ml-4 space-y-1 border-l border-border-default pl-1.5">
              {items.map((decision) => (
                <li key={decision.id}>
                  <DecisionRow
                    decision={decision}
                    isSelected={decision.id === selectedDecisionId}
                    reviewStatus={reviewStatusById.get(decision.id) ?? "unreviewed"}
                    onSelect={() => onDecisionSelect(decision.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="h-3" />
    </nav>
  );
}

type DecisionRowProps = { decision: Decision; isSelected: boolean; reviewStatus: ItemReviewStatus; onSelect: () => void };

function DecisionRow({ decision, isSelected, reviewStatus, onSelect }: DecisionRowProps) {
  const riskColor = DECISION_RISK_COLORS[decision.risk];
  const producedKinds = [...new Set(decision.produced.map((producedArtifact) => producedArtifact.kind))];
  return (
    <button
      type="button"
      id={decisionButtonId(decision.id)}
      onClick={onSelect}
      aria-current={isSelected ? "true" : undefined}
      className={`flex w-full gap-2.5 rounded-md px-2.5 py-2 text-left ${isSelected ? "bg-selected" : "hover:bg-canvas-subtle"}`}
    >
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: riskColor }} title={`${decision.risk} risk`} />
      <span className="min-w-0 flex-1">
      <span
        className={`line-clamp-2 text-sm leading-5 ${
          isSelected ? "font-medium text-gray-50" : reviewStatus === "reviewed" ? "text-gray-500" : "text-gray-300"
        }`}
      >
        {decision.title}
      </span>
      {(producedKinds.length > 0 || decision.alternatives.length > 0) && (
        <span className="mt-1 flex items-center gap-1.5">
          {producedKinds.map((producedKind) => {
            const kindStyle = PRODUCED_ARTIFACT_KIND_STYLES[producedKind];
            return (
              <span key={producedKind} title={`Produced: ${kindStyle.label}`} className="text-gray-500">
                <kindStyle.Icon size={12} />
              </span>
            );
          })}
          {decision.alternatives.length > 0 && (
            <span className="ml-auto flex items-center gap-0.5 text-[11px] text-gray-500" title="Options it beat">
              <XIcon size={10} />
              {decision.alternatives.length}
            </span>
          )}
        </span>
      )}
      </span>
      <ReviewStatusMark status={reviewStatus} className="mt-0.5" />
    </button>
  );
}
