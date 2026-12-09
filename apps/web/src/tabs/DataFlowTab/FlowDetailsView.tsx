import { useState, type ReactNode } from "react";
import type { DataFlow, FlowCallKind, FlowDetailsRunResponse, FlowStep, FlowStepDetail, FlowStepValue } from "@reviewdesk/shared";
import { formatTimeAgo } from "../../agentContext/formatTimeAgo";
import type { FlowDetailsRunning } from "../../api/useFlowDetails";
import { RunProgress } from "../../bigPicture/RunProgress";
import type { FileViewTarget } from "../../layout/FileViewerDrawer";
import { CodeSnippet } from "../../ui/CodeSnippet";
import { AlertIcon, ArrowRightIcon, ChevronRightIcon } from "../../ui/icons";

const CALL_KIND_LABELS: Record<FlowCallKind, string> = {
  function: "Calls",
  query: "Query",
  command: "Command",
  http: "Request",
  event: "Event",
  other: "Uses",
};

export type FlowDetailsControlProps = {
  flow: DataFlow;
  flowDetailsRun: FlowDetailsRunResponse | undefined;
  running: FlowDetailsRunning | undefined;
  errorMessage: string | undefined;
  isLoading: boolean;
  onStart: () => void;
};

// In the step panel, under what the step already shows: get the flow's details, watch them being made, or, once made,
// see how old they are. The diagram and the rest of the page stay as they are.
export function FlowDetailsControl({ flow, flowDetailsRun, running, errorMessage, isLoading, onStart }: FlowDetailsControlProps) {
  const fileCount = new Set(flow.steps.map((flowStep) => flowStep.path).filter(Boolean)).size;

  if (running) {
    const readFileCount = running.fileCount ?? fileCount;
    return (
      <div className="-mx-3 -mb-3 [&>div]:border-t-0">
        <RunProgress
          runProgress={running}
          progressMessage={`Claude is following this flow through ${readFileCount} ${readFileCount === 1 ? "file" : "files"} and what they call.`}
          usualDurationMilliseconds={flowDetailsRun && !flowDetailsRun.isFromCache ? flowDetailsRun.durationMilliseconds : undefined}
        />
      </div>
    );
  }
  if (isLoading && !flowDetailsRun) return null;

  if (flowDetailsRun) {
    return (
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
        <span title={flowDetailsRun.isFromCache ? undefined : `${Math.round(flowDetailsRun.durationMilliseconds / 1000)} s · $${flowDetailsRun.costUsd.toFixed(2)}`}>
          Details made {formatTimeAgo(flowDetailsRun.generatedAt)}
        </span>
        <span aria-hidden>·</span>
        <button type="button" onClick={onStart} className="text-accent-fg hover:underline">
          Get again
        </button>
        {errorMessage && <span className="w-full text-danger-fg">{errorMessage}</span>}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs leading-5 text-fg-muted">
        See what each step takes, calls and gives back. One Claude run reads the {fileCount} {fileCount === 1 ? "file" : "files"} of
        this flow.
      </p>
      {errorMessage && <p className="text-xs text-danger-fg">{errorMessage}</p>}
      <button
        type="button"
        onClick={onStart}
        className="flex h-7 items-center rounded-md border border-white/10 bg-primary-button px-3 text-xs font-medium text-white hover:bg-primary-button-hover"
      >
        {errorMessage ? "Try again" : "Get details for this flow"}
      </button>
    </div>
  );
}

// Shown above a step's details when a file of the flow changed after they were made.
export function StaleDetailsNote() {
  return (
    <p className="flex items-center gap-1 text-xs text-attention-fg">
      <AlertIcon size={12} /> A file of this flow changed since these details were made.
    </p>
  );
}

type StepDetailSectionsProps = {
  flowStep: FlowStep;
  stepDetail: FlowStepDetail;
  onFileView: (fileViewTarget: FileViewTarget) => void;
};

// One step's details, kept short: each call is one line and shows its code only when opened.
export function StepDetailSections({ flowStep, stepDetail, onFileView }: StepDetailSectionsProps) {
  const hasOutput = Boolean(stepDetail.output.name || stepDetail.output.type || stepDetail.output.description);
  const isEmpty = stepDetail.symbol === "" && stepDetail.inputs.length === 0 && stepDetail.calls.length === 0 && !hasOutput;
  if (isEmpty) return <p className="text-sm text-fg-muted">Claude gave no details for this step.</p>;

  return (
    <div className="space-y-3 text-sm">
      {stepDetail.symbol && (
        <DetailSection label="Runs in">
          <button
            type="button"
            onClick={() => onFileView({ filePath: flowStep.path, line: stepDetail.symbolLine ?? undefined, snippet: stepDetail.symbolLine ? undefined : flowStep.code })}
            title={`View ${flowStep.path}${stepDetail.symbolLine ? ` at line ${stepDetail.symbolLine}` : ""}`}
            className="group flex max-w-full items-center gap-2 text-left"
          >
            <code className="rounded bg-gray-800 px-1.5 py-0.5 font-mono text-xs text-gray-100 group-hover:bg-gray-700">{stepDetail.symbol}</code>
            {stepDetail.symbolLine && <span className="shrink-0 font-mono text-xs text-accent-fg group-hover:underline">line {stepDetail.symbolLine}</span>}
          </button>
        </DetailSection>
      )}
      {stepDetail.inputs.length > 0 && (
        <DetailSection label="Takes">
          <ValueList values={stepDetail.inputs} />
        </DetailSection>
      )}
      {stepDetail.calls.length > 0 && (
        <DetailSection label="Does">
          <ol className="space-y-1">
            {stepDetail.calls.map((flowCall, callIndex) => (
              <CallRow key={callIndex} flowCall={flowCall} filePath={flowStep.path} />
            ))}
          </ol>
        </DetailSection>
      )}
      {hasOutput && (
        <DetailSection label="Gives back">
          <ValueList values={[stepDetail.output]} />
        </DetailSection>
      )}
      {stepDetail.sideEffects.length > 0 && (
        <DetailSection label="Side effects">
          <BulletList items={stepDetail.sideEffects} />
        </DetailSection>
      )}
      {stepDetail.errors.length > 0 && (
        <DetailSection label="On failure">
          <BulletList items={stepDetail.errors} />
        </DetailSection>
      )}
    </div>
  );
}

function CallRow({ flowCall, filePath }: { flowCall: FlowStepDetail["calls"][number]; filePath: string }) {
  const [isCodeShown, setIsCodeShown] = useState(false);
  const hasCode = flowCall.code.trim() !== "";
  const callLine = (
    <>
      <span className="mr-1.5 rounded bg-gray-800 px-1 py-px text-[10px] font-medium uppercase tracking-wide text-fg-muted">
        {CALL_KIND_LABELS[flowCall.kind]}
      </span>
      <code className="break-all font-mono text-xs text-gray-100">{flowCall.name}</code>
      {flowCall.description && <span className="text-gray-300"> · {flowCall.description}</span>}
    </>
  );
  return (
    <li className="space-y-1.5">
      {hasCode ? (
        <button
          type="button"
          onClick={() => setIsCodeShown(!isCodeShown)}
          aria-expanded={isCodeShown}
          title={isCodeShown ? "Hide the code" : "Show the code"}
          className="flex w-full items-start gap-1 rounded-md px-1 py-0.5 text-left leading-6 hover:bg-gray-800/60"
        >
          <ChevronRightIcon size={12} className={`mt-1.5 shrink-0 text-fg-muted transition-transform ${isCodeShown ? "rotate-90" : ""}`} />
          <span className="min-w-0">{callLine}</span>
        </button>
      ) : (
        <p className="px-1 py-0.5 pl-5 leading-6">{callLine}</p>
      )}
      {isCodeShown && <CodeSnippet code={flowCall.code} path={filePath} isVerified={flowCall.isCodeVerified} />}
    </li>
  );
}

function DetailSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ValueList({ values }: { values: readonly FlowStepValue[] }) {
  return (
    <ul className="space-y-0.5">
      {values.map((value, valueIndex) => (
        <li key={valueIndex} className="leading-6">
          {(value.name || value.type) && (
            <code className="break-all font-mono text-xs">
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
