import { useState, type ReactNode } from "react";
import type { Decision } from "@reviewdesk/shared";
import { formatTimeAgo } from "../../agentContext/formatTimeAgo";
import { DECISION_RISK_COLORS, DECISION_RISK_LABELS, DECISION_SOURCE_LABELS } from "../../bigPicture/constants";
import { FileChip } from "../../bigPicture/FileChip";
import { parseTableSchema } from "../../bigPicture/parseTableSchema";
import { SchemaCard } from "../../bigPicture/SchemaCard";
import { PRODUCED_ARTIFACT_KIND_STYLES } from "../../bigPicture/visualStyles";
import { ReviewToggleButton } from "../../review/ReviewControls";
import type { ItemReviewStatus } from "../../review/reviewItems";
import { CodeSnippet } from "../../ui/CodeSnippet";
import { AlertIcon, ArrowRightIcon, CheckIcon, ChevronDownIcon, QuestionIcon, XIcon } from "../../ui/icons";

type DecisionPanelProps = {
  decision: Decision;
  position: number;
  decisionCount: number;
  reviewStatus: ItemReviewStatus;
  onReviewedChange: (isReviewed: boolean) => void;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
  onStep: (offset: -1 | 1) => void;
};

// One decision, always in the same order so the eye knows where to look: header, Situation → Decision → Why, the
// options it beat beside the files, then what it left in the code. A section with nothing in it stays, saying so.
export function DecisionPanel({
  decision,
  position,
  decisionCount,
  reviewStatus,
  onReviewedChange,
  openableFilePaths,
  onFileOpen,
  onStep,
}: DecisionPanelProps) {
  const riskStyle = DECISION_RISK_LABELS[decision.risk];
  const riskColor = DECISION_RISK_COLORS[decision.risk];

  return (
    <article className="mx-auto w-full max-w-5xl space-y-5 px-6 py-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          <span className="flex items-center gap-1.5 font-medium text-gray-200">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: riskColor }} />
            {riskStyle.label}
          </span>
          <span>· {decision.area}</span>
          <span>· {DECISION_SOURCE_LABELS[decision.source]}</span>
          {decision.timestamp && <span>· {formatTimeAgo(decision.timestamp)}</span>}
          {!decision.isEvidenceVerified && (
            <span className="flex items-center gap-1 text-attention-fg" title={`Quoted evidence: "${decision.evidence}"`}>
              <AlertIcon size={12} /> Quote not found in the sources
            </span>
          )}
          <span className="ml-auto flex items-center gap-1">
            <span className="tabular-nums">
              {position} of {decisionCount}
            </span>
            <StepButton label="Previous decision" isDisabled={position <= 1} onClick={() => onStep(-1)} isUp />
            <StepButton label="Next decision" isDisabled={position >= decisionCount} onClick={() => onStep(1)} />
          </span>
        </div>
        <div className="flex items-start gap-4">
          <h2 className="min-w-0 flex-1 text-xl font-semibold leading-7 text-gray-100">{decision.title}</h2>
          <ReviewToggleButton status={reviewStatus} onReviewedChange={onReviewedChange} hasShortcut />
        </div>
      </header>

      <div className="grid items-stretch gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)_auto_minmax(0,1fr)]">
        <StoryBox label="Situation" icon={<QuestionIcon size={13} />}>
          {decision.situation || <span className="text-fg-muted">Not recorded</span>}
        </StoryBox>
        <StoryArrow />
        <StoryBox label="Decision" icon={<CheckIcon size={13} />} isEmphasized>
          {decision.chosen}
        </StoryBox>
        <StoryArrow />
        <StoryBox label="Why" icon={<ArrowRightIcon size={13} />}>
          {decision.reason || <span className="text-fg-muted">Not recorded</span>}
        </StoryBox>
      </div>

      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        <PanelSection title="Options it beat" count={decision.alternatives.length}>
          <ul className="space-y-2">
            {decision.alternatives.map((alternative) => (
              <li key={alternative.option} className="flex gap-2 text-sm">
                <XIcon size={12} className="mt-1 text-fg-muted" />
                <span className="min-w-0">
                  <span className="text-gray-300 line-through decoration-gray-500">{alternative.option}</span>
                  {alternative.whyRejected && <span className="block text-xs text-fg-muted">{alternative.whyRejected}</span>}
                </span>
              </li>
            ))}
          </ul>
        </PanelSection>
        <PanelSection title="Files" count={decision.files.length}>
          <div className="flex flex-wrap gap-1.5">
            {decision.files.map((filePath) => (
              <FileChip key={filePath} filePath={filePath} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
            ))}
          </div>
        </PanelSection>
      </div>

      <PanelSection title="What it produced" count={decision.produced.length}>
        <div className="grid gap-3 xl:grid-cols-2">
          {decision.produced.map((producedArtifact) => (
            <ProducedArtifactView
              key={`${decision.id}:${producedArtifact.path}:${producedArtifact.name}`}
              producedArtifact={producedArtifact}
              openableFilePaths={openableFilePaths}
              onFileOpen={onFileOpen}
            />
          ))}
        </div>
      </PanelSection>
    </article>
  );
}

function StepButton({ label, isDisabled, isUp = false, onClick }: { label: string; isDisabled: boolean; isUp?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={isDisabled}
      onClick={onClick}
      className="flex h-6 w-6 items-center justify-center rounded-md border border-border-default text-gray-300 hover:bg-canvas-subtle disabled:opacity-40"
    >
      <ChevronDownIcon size={14} className={isUp ? "rotate-180" : ""} />
    </button>
  );
}

// A section of the panel with a fixed heading and a count; empty, it says so instead of disappearing.
function PanelSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-border-muted pt-3">
      <h3 className="text-xs font-medium text-fg-muted">
        {title}
        <span className="ml-1.5 tabular-nums">{count}</span>
      </h3>
      {count > 0 ? children : <p className="text-sm text-gray-600">None recorded</p>}
    </section>
  );
}

function StoryBox({
  label,
  icon,
  isEmphasized = false,
  children,
}: {
  label: string;
  icon: ReactNode;
  isEmphasized?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`rounded-md border px-3 py-2.5 ${isEmphasized ? "border-border-default bg-canvas-subtle" : "border-border-muted"}`}>
      <p className={`mb-1 flex items-center gap-1.5 text-xs font-medium ${isEmphasized ? "text-gray-200" : "text-fg-muted"}`}>
        {icon}
        {label}
      </p>
      <p className={`text-sm leading-6 ${isEmphasized ? "font-medium text-gray-50" : "text-gray-300"}`}>{children}</p>
    </div>
  );
}

function StoryArrow() {
  return (
    <span className="flex items-center justify-center text-gray-700 max-md:rotate-90" aria-hidden="true">
      <ArrowRightIcon size={14} />
    </span>
  );
}

function ProducedArtifactView({
  producedArtifact,
  openableFilePaths,
  onFileOpen,
}: {
  producedArtifact: Decision["produced"][number];
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
}) {
  const kindStyle = PRODUCED_ARTIFACT_KIND_STYLES[producedArtifact.kind];
  const tableSchema =
    producedArtifact.kind === "table" || producedArtifact.kind === "migration" ? parseTableSchema(producedArtifact.snippet) : null;
  const [isShowingCode, setIsShowingCode] = useState(tableSchema === null);
  const hasSnippet = producedArtifact.snippet.trim() !== "";

  return (
    <div className="min-w-0 space-y-1.5">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="flex items-center gap-1 text-xs text-fg-muted">
          <kindStyle.Icon size={12} />
          {kindStyle.label}
        </span>
        <span className="min-w-0 break-all font-mono text-gray-100">{producedArtifact.name}</span>
        {tableSchema && hasSnippet && (
          <button type="button" onClick={() => setIsShowingCode(!isShowingCode)} className="text-xs text-accent-fg hover:underline">
            {isShowingCode ? "Hide code" : "Show code"}
          </button>
        )}
      </p>
      {tableSchema && <SchemaCard tableSchema={tableSchema} />}
      {hasSnippet && isShowingCode && (
        <CodeSnippet code={producedArtifact.snippet} path={producedArtifact.path} isVerified={producedArtifact.isSnippetVerified} />
      )}
      {!hasSnippet && <FileChip filePath={producedArtifact.path} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />}
    </div>
  );
}
