import type { DataFlow, FlowStep, FlowStepLayer } from "@reviewdesk/shared";
import { PlayIcon } from "../ui/icons";
import { BRANCH_CHANGE_STATUS_STYLES } from "./constants";
import { StatusDot } from "./StatusDot";
import { LAYER_ORDER, LAYER_STYLES, STATUS_BOX_STYLES } from "./visualStyles";

type FlowDiagramProps = {
  flow: DataFlow;
  selectedStepIndex: number;
  onStepSelect: (stepIndex: number) => void;
};

// The lanes a flow passes through, in request order, each only once.
export function findFlowLanes(flow: DataFlow): FlowStepLayer[] {
  return LAYER_ORDER.filter((layer) => flow.steps.some((flowStep) => flowStep.layer === layer));
}

// A swimlane diagram: one lane per layer, each step a box in its lane, arrows from step to step.
// Columns have no gaps, so a lane's centre is always (index + 0.5) / laneCount of the width and arrows need no measuring.
export function FlowDiagram({ flow, selectedStepIndex, onStepSelect }: FlowDiagramProps) {
  const lanes = findFlowLanes(flow);
  const laneCount = lanes.length;
  const gridStyle = { gridTemplateColumns: `repeat(${laneCount}, minmax(0, 1fr))` };
  const laneIndexOf = (flowStep: FlowStep) => lanes.indexOf(flowStep.layer);
  const firstLaneIndex = flow.steps[0] ? laneIndexOf(flow.steps[0]) : 0;

  return (
    <div className="relative overflow-hidden rounded-md border border-border-default">
      <div className="pointer-events-none absolute inset-0 grid" style={gridStyle} aria-hidden="true">
        {lanes.map((layer, laneIndex) => (
          <div key={layer} className={`relative ${laneIndex > 0 ? "border-l border-border-muted/60" : ""}`}>
            <span className="absolute top-10 bottom-0 left-1/2 border-l border-dashed border-gray-800" />
          </div>
        ))}
      </div>

      <div className="relative">
        <div className="grid border-b border-border-muted" style={gridStyle}>
          {lanes.map((layer) => {
            const { label, Icon } = LAYER_STYLES[layer];
            return (
              <div key={layer} className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-fg-muted">
                <Icon size={14} />
                {label}
              </div>
            );
          })}
        </div>

        <div className="px-0 pt-4 pb-5">
          <div className="grid" style={gridStyle}>
            <div className="flex justify-center px-2" style={{ gridColumn: firstLaneIndex + 1 }}>
              <span className="flex max-w-full items-start gap-1.5 rounded-md border border-border-default bg-canvas-subtle px-2.5 py-1 text-xs leading-4 text-gray-200">
                <PlayIcon size={10} className="mt-0.5 text-fg-muted" />
                <span className="line-clamp-2" title={flow.trigger}>
                  {flow.trigger || "Start"}
                </span>
              </span>
            </div>
          </div>

          {flow.steps.map((flowStep, stepIndex) => {
            const fromLaneIndex = stepIndex === 0 ? firstLaneIndex : laneIndexOf(flow.steps[stepIndex - 1]!);
            const toLaneIndex = laneIndexOf(flowStep);
            return (
              <div key={`${stepIndex}:${flowStep.title}`}>
                <FlowConnector fromShare={(fromLaneIndex + 0.5) / laneCount} toShare={(toLaneIndex + 0.5) / laneCount} />
                <div className="grid" style={gridStyle}>
                  <div className="px-2" style={{ gridColumn: toLaneIndex + 1 }}>
                    <FlowStepBox
                      flowStep={flowStep}
                      stepNumber={stepIndex + 1}
                      isSelected={stepIndex === selectedStepIndex}
                      onSelect={() => onStepSelect(stepIndex)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// An elbow arrow between two lanes, drawn in a 100×100 box stretched to the row, with a fixed-size head.
const CONNECTOR_COLOR = "#656c76";

function FlowConnector({ fromShare, toShare }: { fromShare: number; toShare: number }) {
  const fromX = fromShare * 100;
  const toX = toShare * 100;
  return (
    <div className="relative h-7" aria-hidden="true">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          d={`M ${fromX} 0 V 45 H ${toX} V 100`}
          fill="none"
          stroke={CONNECTOR_COLOR}
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute bottom-0 h-0 w-0 -translate-x-1/2 border-x-[5px] border-t-[7px] border-x-transparent"
        style={{ left: `${toX}%`, borderTopColor: CONNECTOR_COLOR }}
      />
    </div>
  );
}

function FlowStepBox({
  flowStep,
  stepNumber,
  isSelected,
  onSelect,
}: {
  flowStep: FlowStep;
  stepNumber: number;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const statusBoxStyle = STATUS_BOX_STYLES[flowStep.status];
  const fileName = flowStep.path.split("/").pop() ?? "";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      title={`${flowStep.title}${flowStep.path ? `\n${flowStep.path}` : ""}`}
      className={`block w-full rounded-md border bg-canvas px-2.5 py-2 text-left transition hover:bg-canvas-subtle ${statusBoxStyle.className} ${
        isSelected ? "ring-2 ring-accent-fg ring-offset-2 ring-offset-canvas" : ""
      }`}
    >
      <span className="flex items-start gap-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gray-800 text-[11px] font-semibold text-gray-200 tabular-nums">
          {stepNumber}
        </span>
        <span className="line-clamp-3 min-w-0 text-[13px] leading-5 font-medium [overflow-wrap:anywhere] text-gray-100">{flowStep.title}</span>
      </span>
      <span className="mt-1.5 flex items-center gap-1.5 pl-7 text-[11px]">
        <StatusDot status={flowStep.status} />
        <span className="shrink-0 text-fg-muted">{BRANCH_CHANGE_STATUS_STYLES[flowStep.status].label}</span>
        {fileName && <span className="min-w-0 truncate font-mono text-gray-500">{fileName}</span>}
      </span>
    </button>
  );
}
