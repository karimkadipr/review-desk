import type { Decision } from "@reviewdesk/shared";
import {
  DECISION_RISK_CLASS_NAMES,
  DECISION_SOURCE_BORDER_CLASS_NAMES,
} from "../../decisions/constants";
import { sortDecisionsByTime } from "../../decisions/filterDecisions";

type DecisionTimelineProps = {
  decisions: readonly Decision[];
  selectedDecisionId: string | undefined;
  highlightedDecisionIds: ReadonlySet<string> | undefined;
  onDecisionSelect: (decisionId: string) => void;
};

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// A horizontal strip in the order decisions were made, for following how the build went.
export function DecisionTimeline({
  decisions,
  selectedDecisionId,
  highlightedDecisionIds,
  onDecisionSelect,
}: DecisionTimelineProps) {
  const { datedDecisions, undatedDecisions } = sortDecisionsByTime(decisions);

  function renderCard(decision: Decision, timeLabel: string) {
    const isFileHighlighted = highlightedDecisionIds?.has(decision.id);
    return (
      <li
        key={decision.id}
        className="flex w-48 shrink-0 flex-col items-center"
      >
        <span className="mb-1 h-4 text-xs text-gray-400">{timeLabel}</span>
        <span className="z-10 mb-2 h-3 w-3 rounded-full border-2 border-gray-950 bg-gray-400" />
        <button
          type="button"
          onClick={() => onDecisionSelect(decision.id)}
          className={`w-44 rounded-md border-2 px-3 py-2 text-left text-sm leading-tight font-medium shadow-sm ${
            DECISION_RISK_CLASS_NAMES[decision.risk]
          } ${DECISION_SOURCE_BORDER_CLASS_NAMES[decision.source]} ${
            isFileHighlighted === true
              ? "ring-4 ring-blue-400"
              : isFileHighlighted === false
                ? "opacity-35"
                : ""
          } ${decision.id === selectedDecisionId ? "outline-2 outline-offset-2 outline-gray-100" : ""}`}
        >
          {decision.title}
          <span className="mt-1 block text-xs font-normal text-gray-400">
            {decision.area}
          </span>
        </button>
      </li>
    );
  }

  return (
    <div className="h-full overflow-auto p-6">
      {datedDecisions.length === 0 ? (
        <p className="mb-4 text-sm text-gray-400">
          No decision has a time: they were inferred from the diff, or the log
          lines have no timestamp.
        </p>
      ) : (
        <ol className="relative flex gap-2 pb-4 before:absolute before:top-[1.65rem] before:right-0 before:left-0 before:h-px before:bg-gray-700">
          {datedDecisions.map((decision) =>
            renderCard(
              decision,
              TIME_FORMAT.format(new Date(decision.timestamp ?? "")),
            ),
          )}
        </ol>
      )}
      {undatedDecisions.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-xs font-semibold tracking-wide text-gray-400 uppercase">
            Undated
          </p>
          <ol className="flex flex-wrap gap-2">
            {undatedDecisions.map((decision) => renderCard(decision, ""))}
          </ol>
        </div>
      )}
    </div>
  );
}
