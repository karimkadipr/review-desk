import { useState } from "react";
import type { BigPictureRunResponse, DataFlow, FlowDirection } from "@reviewdesk/shared";
import type { BranchRunState } from "../../api/useBranchRun";
import type { FlowDetailsState } from "../../api/useFlowDetails";
import type { ItemReviews } from "../../api/useItemReviews";
import { BranchRunHeader } from "../../bigPicture/BranchRunHeader";
import { BRANCH_CHANGE_STATUS_STYLES, FLOW_DIRECTION_LABELS } from "../../bigPicture/constants";
import { FileChip } from "../../bigPicture/FileChip";
import { FlowDiagram } from "../../bigPicture/FlowDiagram";
import { StatusDot } from "../../bigPicture/StatusDot";
import { StatusPill } from "../../bigPicture/StatusPill";
import { LAYER_STYLES } from "../../bigPicture/visualStyles";
import type { FileViewTarget } from "../../layout/FileViewerDrawer";
import { ReviewToggleButton, useReviewShortcut } from "../../review/ReviewControls";
import { flowReviewItem, type ItemReviewStatus } from "../../review/reviewItems";
import { CodeSnippet } from "../../ui/CodeSnippet";
import { ChevronDownIcon, ChevronRightIcon, FileIcon } from "../../ui/icons";
import { FlowDetailsControl, StaleDetailsNote, StepDetailSections, type FlowDetailsControlProps } from "./FlowDetailsView";
import { FlowList } from "./FlowList";

type DataFlowTabProps = {
  bigPictureRunState: BranchRunState<BigPictureRunResponse>;
  // The flow shown on the right, kept by App so it survives switching tabs and can be picked from Overview.
  selectedFlowId: string | undefined;
  onFlowSelect: (flowId: string) => void;
  openableFilePaths: ReadonlySet<string>;
  itemReviews: ItemReviews;
  onRunBigPicture: () => void;
  onFileOpen: (filePath: string) => void;
  flowDetails: FlowDetailsState;
  onFileView: (fileViewTarget: FileViewTarget) => void;
};

// Each thing the feature does with data, listed on the left; the chosen one on the right as a swimlane diagram through
// the layers, with the real command at each step and whether that step is new on the branch or existing code it plugs
// into. Each half scrolls on its own, like Decisions.
export function DataFlowTab({
  bigPictureRunState,
  selectedFlowId,
  onFlowSelect,
  openableFilePaths,
  itemReviews,
  onRunBigPicture,
  onFileOpen,
  flowDetails,
  onFileView,
}: DataFlowTabProps) {
  const bigPictureRun = bigPictureRunState.run;
  const flows = bigPictureRun?.flows ?? [];
  // A new run may not have the selected flow any more: the first one is shown instead.
  const selectedFlow = flows.find((flow) => flow.id === selectedFlowId) ?? flows[0];
  const selectedReviewStatus = selectedFlow ? itemReviews.readStatus(flowReviewItem(selectedFlow)) : "unreviewed";
  function setSelectedReviewed(isReviewed: boolean) {
    if (selectedFlow) itemReviews.setReviewed(flowReviewItem(selectedFlow), isReviewed);
  }
  useReviewShortcut(selectedFlow ? () => setSelectedReviewed(selectedReviewStatus !== "reviewed") : undefined);

  return (
    <div className="flex h-full flex-col">
      <BranchRunHeader
        runState={bigPictureRunState}
        firstRunLabel="Explain this branch"
        onRun={onRunBigPicture}
      />
      {selectedFlow ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="shrink-0 border-border-muted max-lg:border-b lg:w-72 lg:overflow-y-auto lg:border-r">
            <FlowList
              flows={flows}
              selectedFlowId={selectedFlow.id}
              readReviewStatus={(flow) => itemReviews.readStatus(flowReviewItem(flow))}
              onFlowSelect={onFlowSelect}
            />
          </aside>
          <div className="min-w-0 flex-1 lg:overflow-y-auto">
            <FlowSection
              key={selectedFlow.id}
              flow={selectedFlow}
              reviewStatus={selectedReviewStatus}
              onReviewedChange={setSelectedReviewed}
              openableFilePaths={openableFilePaths}
              onFileOpen={onFileOpen}
              onFileView={onFileView}
              flowDetails={flowDetails}
            />
          </div>
        </div>
      ) : (
        bigPictureRunState.status !== "running" &&
        bigPictureRunState.status !== "loading" && (
          <p className="max-w-2xl p-6 text-gray-300">
            {bigPictureRun
              ? "Claude found no data flows in this branch."
              : "Data flow draws how data moves through the feature, from what the user does to the database command and back, step by step with the real code. It comes from the same run as Overview."}
          </p>
        )
      )}
    </div>
  );
}

function FlowSection({
  flow,
  reviewStatus,
  onReviewedChange,
  openableFilePaths,
  onFileOpen,
  onFileView,
  flowDetails,
}: {
  flow: DataFlow;
  reviewStatus: ItemReviewStatus;
  onReviewedChange: (isReviewed: boolean) => void;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onFileView: (fileViewTarget: FileViewTarget) => void;
  flowDetails: FlowDetailsState;
}) {
  const [selectedStepIndex, setSelectedStepIndex] = useState(0);
  const flowDetailsRun = flowDetails.flowDetailsByFlowId[flow.id];

  return (
    <section className="mx-auto w-full max-w-7xl space-y-4 px-6 py-5">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-lg font-semibold text-gray-100">{flow.name}</h2>
          <span className="text-sm text-fg-muted">
            {FLOW_DIRECTION_LABELS[flow.direction]} · {flow.trigger}
          </span>
          <span className="ml-auto flex items-center gap-4">
            <StepStatusCounts flow={flow} />
            <ReviewToggleButton status={reviewStatus} onReviewedChange={onReviewedChange} hasShortcut />
          </span>
        </div>
        <p className="max-w-3xl leading-6 text-gray-300">{flow.summary}</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <FlowDiagram flow={flow} selectedStepIndex={selectedStepIndex} onStepSelect={setSelectedStepIndex} />
        <div className="lg:sticky lg:top-4 lg:self-start">
          <StepDetails
            flow={flow}
            stepIndex={selectedStepIndex}
            onStepSelect={setSelectedStepIndex}
            flowDetailsControl={{
              flow,
              flowDetailsRun,
              running: flowDetails.runningByFlowId[flow.id],
              errorMessage: flowDetails.errorMessageByFlowId[flow.id],
              isLoading: flowDetails.isLoading,
              onStart: () => flowDetails.startFlowDetails(flow.id),
            }}
            openableFilePaths={openableFilePaths}
            onFileOpen={onFileOpen}
            onFileView={onFileView}
          />
        </div>
      </div>
    </section>
  );
}

// How much of the flow is new work, as counts beside the status dots.
function StepStatusCounts({ flow }: { flow: DataFlow }) {
  const stepCountByStatus = { new: 0, changed: 0, unchanged: 0 };
  flow.steps.forEach((flowStep) => {
    stepCountByStatus[flowStep.status] += 1;
  });
  return (
    <span className="flex items-center gap-3 text-xs text-fg-muted tabular-nums">
      {(["new", "changed", "unchanged"] as const)
        .filter((status) => stepCountByStatus[status] > 0)
        .map((status) => (
          <span key={status} className="flex items-center gap-1.5">
            <StatusDot status={status} />
            {stepCountByStatus[status]} {BRANCH_CHANGE_STATUS_STYLES[status].label.toLowerCase()}
          </span>
        ))}
    </span>
  );
}

function StepDetails({
  flow,
  stepIndex,
  onStepSelect,
  flowDetailsControl,
  openableFilePaths,
  onFileOpen,
  onFileView,
}: {
  flow: DataFlow;
  stepIndex: number;
  onStepSelect: (stepIndex: number) => void;
  flowDetailsControl: FlowDetailsControlProps;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onFileView: (fileViewTarget: FileViewTarget) => void;
}) {
  const flowStep = flow.steps[stepIndex];
  if (!flowStep) return null;
  const { label, Icon } = LAYER_STYLES[flowStep.layer];
  const { flowDetailsRun } = flowDetailsControl;
  const stepDetail = flowDetailsControl.running ? undefined : flowDetailsRun?.steps[stepIndex];
  const nextStep = flow.steps[stepIndex + 1];
  return (
    <div className="flex flex-col overflow-hidden rounded-md border border-border-default lg:max-h-[calc(100vh_-_24rem)]">
      <div className="flex items-center gap-2 border-b border-border-muted px-3 py-2 text-xs text-fg-muted">
        <span className="flex items-center gap-1.5">
          <Icon size={13} />
          {label}
        </span>
        <span className="tabular-nums">
          · Step {stepIndex + 1} of {flow.steps.length}
        </span>
        <span className="ml-auto flex gap-1">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => onStepSelect(stepIndex - 1)}
            aria-label="Previous step"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-border-default text-gray-300 hover:bg-gray-800 disabled:opacity-30"
          >
            <ChevronDownIcon size={14} className="rotate-180" />
          </button>
          <button
            type="button"
            disabled={stepIndex === flow.steps.length - 1}
            onClick={() => onStepSelect(stepIndex + 1)}
            aria-label="Next step"
            className="flex h-6 w-6 items-center justify-center rounded-md border border-border-default text-gray-300 hover:bg-gray-800 disabled:opacity-30"
          >
            <ChevronDownIcon size={14} />
          </button>
        </span>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <div className="space-y-1">
          <p className="font-semibold text-gray-100">{flowStep.title}</p>
          <StatusPill status={flowStep.status} />
        </div>
        {flowStep.detail && <p className="leading-6 text-gray-300">{flowStep.detail}</p>}
        {flowStep.code.trim() ? (
          <CodeSnippet code={flowStep.code} path={flowStep.path} isVerified={flowStep.isCodeVerified} />
        ) : (
          flowStep.path && <FileChip filePath={flowStep.path} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
        )}
        {flowStep.path && (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <button
              type="button"
              onClick={() => onFileView({ filePath: flowStep.path, snippet: flowStep.code })}
              title={`Read the whole of ${flowStep.path}, at this step's code`}
              className="flex items-center gap-1 text-accent-fg hover:underline"
            >
              <FileIcon size={12} /> View file
            </button>
            {openableFilePaths.has(flowStep.path) && (
              <button
                type="button"
                onClick={() => onFileOpen(flowStep.path)}
                className="flex items-center gap-1 text-accent-fg hover:underline"
              >
                Open the diff <ChevronRightIcon size={12} />
              </button>
            )}
          </span>
        )}
        <div className="space-y-3 border-t border-border-muted pt-3">
          {stepDetail && flowDetailsRun && !flowDetailsRun.isCurrent && <StaleDetailsNote />}
          {stepDetail && <StepDetailSections key={stepIndex} flowStep={flowStep} stepDetail={stepDetail} onFileView={onFileView} />}
          <FlowDetailsControl {...flowDetailsControl} />
        </div>
      </div>
      {stepDetail?.handsOver && nextStep && (
        <button
          type="button"
          onClick={() => onStepSelect(stepIndex + 1)}
          title="Go to the next step"
          className="flex shrink-0 items-center gap-2 border-t border-border-muted bg-canvas-subtle px-3 py-2 text-left text-xs text-fg-muted hover:bg-gray-800"
        >
          <span className="min-w-0 flex-1">
            Passes <span className="text-gray-200">{stepDetail.handsOver}</span> to step {stepIndex + 2}:{" "}
            <span className="text-gray-300">{nextStep.title}</span>
          </span>
          <ChevronRightIcon size={12} className="shrink-0" />
        </button>
      )}
    </div>
  );
}
