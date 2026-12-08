import type { KeyboardEvent } from "react";
import type { DataFlow } from "@reviewdesk/shared";
import { StatusLegend } from "../../bigPicture/StatusLegend";
import { ReviewProgress, ReviewStatusMark } from "../../review/ReviewControls";
import type { ItemReviewStatus } from "../../review/reviewItems";

type FlowListProps = {
  flows: readonly DataFlow[];
  selectedFlowId: string;
  readReviewStatus: (flow: DataFlow) => ItemReviewStatus;
  onFlowSelect: (flowId: string) => void;
};

function flowButtonId(flowId: string) {
  return `flow-row-${flowId}`;
}

// Every data flow of the branch in one column: its name, what starts it, and how many of its steps are new work.
// Arrow keys move, like the decision list.
export function FlowList({ flows, selectedFlowId, readReviewStatus, onFlowSelect }: FlowListProps) {
  const reviewStatusById = new Map(flows.map((flow) => [flow.id, readReviewStatus(flow)]));
  const reviewedCount = flows.filter((flow) => reviewStatusById.get(flow.id) === "reviewed").length;
  function moveSelection(keyboardEvent: KeyboardEvent) {
    if (keyboardEvent.key !== "ArrowDown" && keyboardEvent.key !== "ArrowUp") return;
    keyboardEvent.preventDefault();
    const selectedIndex = flows.findIndex((flow) => flow.id === selectedFlowId);
    const nextFlow = flows[selectedIndex + (keyboardEvent.key === "ArrowDown" ? 1 : -1)];
    if (!nextFlow) return;
    onFlowSelect(nextFlow.id);
    document.getElementById(flowButtonId(nextFlow.id))?.focus();
  }

  return (
    <nav aria-label="Data flows" onKeyDown={moveSelection}>
      <div className="sticky top-0 z-10 space-y-2 border-b border-border-muted bg-canvas px-3 py-3">
        <p className="text-sm font-semibold text-gray-100">
          {flows.length} {flows.length === 1 ? "flow" : "flows"}
        </p>
        <StatusLegend />
        <ReviewProgress reviewedCount={reviewedCount} totalCount={flows.length} />
      </div>
      <ul className="space-y-1 px-2 py-3">
        {flows.map((flow) => {
          const isSelected = flow.id === selectedFlowId;
          const reviewStatus = reviewStatusById.get(flow.id) ?? "unreviewed";
          const newStepCount = flow.steps.filter((flowStep) => flowStep.status === "new").length;
          return (
            <li key={flow.id}>
              <button
                type="button"
                id={flowButtonId(flow.id)}
                onClick={() => onFlowSelect(flow.id)}
                aria-current={isSelected ? "true" : undefined}
                className={`flex w-full gap-2.5 rounded-md px-2.5 py-2 text-left ${isSelected ? "bg-selected" : "hover:bg-canvas-subtle"}`}
              >
                <span className="min-w-0 flex-1">
                <span
                  className={`line-clamp-2 text-sm leading-5 ${
                    isSelected ? "font-medium text-gray-50" : reviewStatus === "reviewed" ? "text-gray-500" : "text-gray-300"
                  }`}
                >
                  {flow.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-fg-muted">{flow.trigger}</span>
                <span className="mt-1 block text-[11px] text-gray-500 tabular-nums">
                  {flow.steps.length} steps{newStepCount > 0 && <> · <span className="text-success-fg">{newStepCount} new</span></>}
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
