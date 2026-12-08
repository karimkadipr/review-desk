import type { ReactNode } from "react";
import type { DataFlow, FlowCallKind, FlowDetailsRunResponse, FlowStep, FlowStepDetail, FlowStepValue } from "@reviewdesk/shared";
import { formatTimeAgo } from "../../agentContext/formatTimeAgo";
import type { FlowDetailsRunning } from "../../api/useFlowDetails";
import { RunProgress } from "../../bigPicture/RunProgress";
import { StatusPill } from "../../bigPicture/StatusPill";
import { LAYER_STYLES } from "../../bigPicture/visualStyles";
import type { FileViewTarget } from "../../layout/FileViewerDrawer";
import { CodeSnippet } from "../../ui/CodeSnippet";
import { AlertIcon, ArrowRightIcon, ChevronDownIcon } from "../../ui/icons";

const CALL_KIND_LABELS: Record<FlowCallKind, string> = {
  function: "Calls",
  query: "Query",
  command: "Command",
  http: "Request",
  event: "Event",
  other: "Uses",
};

type FlowDetailsViewProps = {
  flow: DataFlow;
  flowDetailsRun: FlowDetailsRunResponse | undefined;
  running: FlowDetailsRunning | undefined;
  errorMessage: string | undefined;
  isLoading: boolean;
  onStart: () => void;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onFileView: (fileViewTarget: FileViewTarget) => void;
};

// The flow in depth: at each step the function that runs, what it takes, what it calls, what it gives back and what it
// hands on. Made for one flow at a time, only when asked for.
export function FlowDetailsView({
  flow,
  flowDetailsRun,
  running,
  errorMessage,
  isLoading,
  onStart,
  openableFilePaths,
  onFileOpen,
  onFileView,
}: FlowDetailsViewProps) {
  const fileCount = new Set(flow.steps.map((flowStep) => flowStep.path).filter(Boolean)).size;

  if (running) {
    return (
      <div className="overflow-hidden rounded-md border border-border-default [&>div]:border-t-0">
        <RunProgress
          runProgress={running}
          progressMessage={`Claude is following this flow through ${running.fileCount ?? fileCount} ${(running.fileCount ?? fileCount) === 1 ? "file" : "files"} and what they call.`}
          usualDurationMilliseconds={flowDetailsRun && !flowDetailsRun.isFromCache ? flowDetailsRun.durationMilliseconds : undefined}
        />
      </div>
    );
  }

  if (!flowDetailsRun) {
    if (isLoading) return <p className="text-sm text-fg-muted">Loading the details…</p>;
    return (
      <div className="max-w-2xl space-y-3 rounded-md border border-border-default bg-canvas-subtle p-4">
        <p className="font-semibold text-gray-100">No details for this flow yet</p>
        <p className="text-sm leading-6 text-gray-300">
          The details show, at each step, which function runs, what it takes, what it calls (functions, queries, commands,
          requests), what it gives back and what it hands to the next step. They come from one Claude run that reads the{" "}
          {fileCount} {fileCount === 1 ? "file" : "files"} this flow passes through, and are kept until those files change.
        </p>
        {errorMessage && <p className="text-sm text-danger-fg">{errorMessage}</p>}
        <button
          type="button"
          onClick={onStart}
          className="flex h-8 items-center rounded-md border border-white/10 bg-primary-button px-3 text-sm font-medium text-white hover:bg-primary-button-hover"
        >
          {errorMessage ? "Try again" : "Get details for this flow"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
        {!flowDetailsRun.isCurrent && (
          <span className="flex items-center gap-1 text-attention-fg">
            <AlertIcon size={12} /> A file this flow passes through changed since these details were made.
          </span>
        )}
        {errorMessage && <span className="text-danger-fg">{errorMessage}</span>}
        <span
          className="ml-auto"
          title={flowDetailsRun.isFromCache ? undefined : `${Math.round(flowDetailsRun.durationMilliseconds / 1000)} s · $${flowDetailsRun.costUsd.toFixed(2)}`}
        >
          Details made {formatTimeAgo(flowDetailsRun.generatedAt)}
        </span>
        <button
          type="button"
          onClick={onStart}
          className="flex h-7 items-center rounded-md border border-border-default px-3 font-medium text-gray-200 hover:bg-canvas-subtle"
        >
          Get again
        </button>
      </div>
      <ol className="space-y-0">
        {flow.steps.map((flowStep, stepIndex) => {
          const stepDetail = flowDetailsRun.steps[stepIndex];
          const isLastStep = stepIndex === flow.steps.length - 1;
          return (
            // The steps never reorder, so their position is a stable key.
            <li key={stepIndex}>
              <StepDetailCard
                stepNumber={stepIndex + 1}
                flowStep={flowStep}
                stepDetail={stepDetail}
                openableFilePaths={openableFilePaths}
                onFileOpen={onFileOpen}
                onFileView={onFileView}
              />
              {!isLastStep && <HandOver text={stepDetail?.handsOver ?? ""} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function HandOver({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 py-1.5 pl-5 text-xs text-fg-muted">
      <span className="flex flex-col items-center text-gray-600">
        <span className="h-2 w-px bg-gray-600" />
        <ChevronDownIcon size={12} />
      </span>
      {text && (
        <span>
          passes <span className="text-gray-300">{text}</span>
        </span>
      )}
    </div>
  );
}

type StepDetailCardProps = {
  stepNumber: number;
  flowStep: FlowStep;
  stepDetail: FlowStepDetail | undefined;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onFileView: (fileViewTarget: FileViewTarget) => void;
};

function StepDetailCard({ stepNumber, flowStep, stepDetail, openableFilePaths, onFileOpen, onFileView }: StepDetailCardProps) {
  const { label, Icon } = LAYER_STYLES[flowStep.layer];
  const hasDetail =
    stepDetail !== undefined &&
    (stepDetail.symbol !== "" || stepDetail.inputs.length > 0 || stepDetail.calls.length > 0 || stepDetail.output.description !== "");
  const location = flowStep.path ? `${flowStep.path}${stepDetail?.symbolLine ? `:${stepDetail.symbolLine}` : ""}` : "";

  return (
    <section className="overflow-hidden rounded-md border border-border-default">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border-muted bg-canvas-subtle px-3 py-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gray-800 text-[11px] font-semibold text-gray-200 tabular-nums">
          {stepNumber}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-fg-muted">
          <Icon size={13} />
          {label}
        </span>
        <span className="font-semibold text-gray-100">{flowStep.title}</span>
        <StatusPill status={flowStep.status} />
        {location && (
          <span className="ml-auto flex min-w-0 items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                onFileView({ filePath: flowStep.path, line: stepDetail?.symbolLine ?? undefined, snippet: stepDetail?.symbolLine ? undefined : flowStep.code })
              }
              title={`View ${flowStep.path}${stepDetail?.symbolLine ? ` at line ${stepDetail.symbolLine}` : ""}`}
              className="min-w-0 truncate font-mono text-accent-fg hover:underline"
            >
              {location}
            </button>
            {openableFilePaths.has(flowStep.path) && (
              <button type="button" onClick={() => onFileOpen(flowStep.path)} className="shrink-0 text-fg-muted hover:text-gray-100 hover:underline">
                Diff
              </button>
            )}
          </span>
        )}
      </header>
      {hasDetail && stepDetail ? (
        <div className="space-y-3 p-3 text-sm">
          {stepDetail.symbol && (
            <p className="text-gray-300">
              Runs in <code className="rounded bg-gray-800 px-1.5 py-0.5 font-mono text-xs text-gray-100">{stepDetail.symbol}</code>
            </p>
          )}
          <DetailRow label="Takes">
            {stepDetail.inputs.length === 0 ? <Muted>Nothing the code names</Muted> : <ValueList values={stepDetail.inputs} />}
          </DetailRow>
          {stepDetail.calls.length > 0 && (
            <DetailRow label="Does">
              <ol className="space-y-2">
                {stepDetail.calls.map((flowCall, callIndex) => (
                  <li key={callIndex} className="space-y-1.5">
                    <p className="leading-6">
                      <span className="mr-2 rounded bg-gray-800 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-fg-muted">
                        {CALL_KIND_LABELS[flowCall.kind]}
                      </span>
                      <code className="font-mono text-xs text-gray-100">{flowCall.name}</code>
                      {flowCall.description && <span className="text-gray-300"> · {flowCall.description}</span>}
                    </p>
                    {flowCall.code.trim() && <CodeSnippet code={flowCall.code} path={flowStep.path} isVerified={flowCall.isCodeVerified} />}
                  </li>
                ))}
              </ol>
            </DetailRow>
          )}
          <DetailRow label="Gives back">
            {stepDetail.output.name || stepDetail.output.type || stepDetail.output.description ? (
              <ValueList values={[stepDetail.output]} />
            ) : (
              <Muted>Nothing</Muted>
            )}
          </DetailRow>
          {stepDetail.sideEffects.length > 0 && (
            <DetailRow label="Side effects">
              <BulletList items={stepDetail.sideEffects} />
            </DetailRow>
          )}
          {stepDetail.errors.length > 0 && (
            <DetailRow label="On failure">
              <BulletList items={stepDetail.errors} />
            </DetailRow>
          )}
        </div>
      ) : (
        <p className="p-3 text-sm text-fg-muted">Claude gave no details for this step. {flowStep.detail}</p>
      )}
    </section>
  );
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-3">
      <p className="pt-0.5 text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ValueList({ values }: { values: readonly FlowStepValue[] }) {
  return (
    <ul className="space-y-1">
      {values.map((value, valueIndex) => (
        <li key={valueIndex} className="leading-6">
          {(value.name || value.type) && (
            <code className="font-mono text-xs">
              <span className="text-gray-100">{value.name}</span>
              {value.name && value.type && <span className="text-fg-muted">: </span>}
              {value.type && <span className="text-accent-fg">{value.type}</span>}
            </code>
          )}
          {value.description && (
            <span className="text-gray-300">
              {value.name || value.type ? <ArrowRightIcon size={11} className="mx-1.5 inline text-gray-600" /> : null}
              {value.description}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function BulletList({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-0.5 pl-4 leading-6 text-gray-300 marker:text-gray-600">
      {items.map((item, itemIndex) => (
        <li key={itemIndex}>{item}</li>
      ))}
    </ul>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-fg-muted">{children}</span>;
}
