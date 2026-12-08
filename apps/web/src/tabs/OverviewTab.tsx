import { useState } from "react";
import type { BigPictureRunResponse, FeaturePart } from "@reviewdesk/shared";
import type { BranchRunState } from "../api/useBranchRun";
import { BranchRunHeader } from "../bigPicture/BranchRunHeader";
import { FEATURE_PART_KIND_LABELS } from "../bigPicture/constants";
import { FileChip } from "../bigPicture/FileChip";
import { LayerPipeline } from "../bigPicture/LayerPipeline";
import { StatusLegend } from "../bigPicture/StatusLegend";
import { StatusDot } from "../bigPicture/StatusDot";
import { FEATURE_MAP_COLUMNS, LAYER_STYLES } from "../bigPicture/visualStyles";
import { Section } from "../ui/Section";
import { ArrowRightIcon, ChevronRightIcon } from "../ui/icons";

type OverviewTabProps = {
  bigPictureRunState: BranchRunState<BigPictureRunResponse>;
  decisionCount: number | undefined;
  openableFilePaths: ReadonlySet<string>;
  onRunBigPicture: () => void;
  onFileOpen: (filePath: string) => void;
  onFlowOpen: (flowId: string) => void;
  onDecisionsOpen: () => void;
  // High and medium red flags plus claims the diff doesn't back up; undefined until the diff is scanned.
  riskCount: number | undefined;
  onRisksOpen: () => void;
};

// The page to read first, most important at the top: what was asked, what to check before anything else, what was
// built, its parts by layer, and how data moves through them.
export function OverviewTab({
  bigPictureRunState,
  decisionCount,
  openableFilePaths,
  onRunBigPicture,
  onFileOpen,
  onFlowOpen,
  onDecisionsOpen,
  riskCount,
  onRisksOpen,
}: OverviewTabProps) {
  const bigPictureRun = bigPictureRunState.run;
  return (
    <div className="flex min-h-full flex-col">
      <BranchRunHeader
        runState={bigPictureRunState}
        firstRunLabel="Explain this branch"
        onRun={onRunBigPicture}
      />
      {bigPictureRun ? (
        <div className="mx-auto w-full max-w-5xl space-y-10 px-6 py-8">
          <header className="space-y-3">
            <p className="text-xs font-medium text-fg-muted">What was asked</p>
            <h1 className="text-lg leading-7 font-medium text-gray-50">{bigPictureRun.overview.requirement}</h1>
            <BranchFacts
              bigPictureRun={bigPictureRun}
              decisionCount={decisionCount}
              riskCount={riskCount}
              onDecisionsOpen={onDecisionsOpen}
              onRisksOpen={onRisksOpen}
            />
          </header>

          {bigPictureRun.overview.reviewFocus.length > 0 && (
            <Section title="Review first" count={bigPictureRun.overview.reviewFocus.length}>
              <ol className="divide-y divide-border-muted rounded-md border border-border-default">
                {bigPictureRun.overview.reviewFocus.map((reviewFocus, focusIndex) => (
                  <li key={reviewFocus} className="flex gap-3 px-4 py-3 leading-6 text-gray-100">
                    <span className="w-4 shrink-0 text-right font-mono text-sm text-attention-fg tabular-nums">{focusIndex + 1}</span>
                    {reviewFocus}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <Section title="What was built">
            <p className="max-w-3xl leading-7 whitespace-pre-line text-gray-300">{bigPictureRun.overview.summary}</p>
          </Section>

          {bigPictureRun.overview.parts.length > 0 && (
            <Section title="Parts" count={bigPictureRun.overview.parts.length} aside={<StatusLegend />}>
              <FeatureMap parts={bigPictureRun.overview.parts} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
            </Section>
          )}

          {bigPictureRun.flows.length > 0 && (
            <Section title="Data flows" count={bigPictureRun.flows.length}>
              <ul className="divide-y divide-border-muted rounded-md border border-border-default">
                {bigPictureRun.flows.map((flow) => {
                  const newStepCount = flow.steps.filter((flowStep) => flowStep.status === "new").length;
                  return (
                    <li key={flow.id}>
                      <button
                        type="button"
                        onClick={() => onFlowOpen(flow.id)}
                        className="group flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-canvas-subtle"
                      >
                        <span className="min-w-0 flex-1 space-y-1">
                          <span className="block font-medium text-gray-100">{flow.name}</span>
                          <span className="block text-sm text-fg-muted">{flow.trigger}</span>
                          <LayerPipeline flow={flow} />
                        </span>
                        <span className="shrink-0 text-xs text-fg-muted tabular-nums">
                          {flow.steps.length} steps · {newStepCount} new
                        </span>
                        <ChevronRightIcon className="shrink-0 text-fg-muted group-hover:text-gray-100" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>
      ) : (
        bigPictureRunState.status !== "running" &&
        bigPictureRunState.status !== "loading" && (
          <div className="max-w-2xl space-y-3 p-6 text-gray-300">
            <p>
              Overview gives you the big picture of this branch before you read any diff: what was asked, a map of the
              tables, endpoints and pages involved, and how data moves between them. Data flow draws each of those
              movements step by step.
            </p>
            <p className="text-fg-muted">
              Claude reads the whole branch (every commit plus uncommitted work), your Claude Code requests since the
              branch started, and follows the code through the repository, read-only. A run can take several minutes and
              is capped at $5. The result is kept, so opening these tabs again is free.
            </p>
          </div>
        )
      )}
    </div>
  );
}

// The size of the branch in one quiet line, with the decisions and the risks one click away.
function BranchFacts({
  bigPictureRun,
  decisionCount,
  riskCount,
  onDecisionsOpen,
  onRisksOpen,
}: {
  bigPictureRun: BigPictureRunResponse;
  decisionCount: number | undefined;
  riskCount: number | undefined;
  onDecisionsOpen: () => void;
  onRisksOpen: () => void;
}) {
  const { parts } = bigPictureRun.overview;
  const { commits, changedFileCount } = bigPictureRun.branchComparison;
  const newPartCount = parts.filter((featurePart) => featurePart.status === "new").length;
  const changedPartCount = parts.filter((featurePart) => featurePart.status === "changed").length;
  const facts = [
    `${commits.length} ${commits.length === 1 ? "commit" : "commits"}`,
    `${changedFileCount} ${changedFileCount === 1 ? "file" : "files"}`,
    `${newPartCount} new and ${changedPartCount} changed parts`,
  ];
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm text-fg-muted tabular-nums">
      {facts.map((fact) => (
        <span key={fact} className="after:ml-2 after:content-['·']">
          {fact}
        </span>
      ))}
      <button type="button" onClick={onDecisionsOpen} className="flex items-center gap-1 text-accent-fg hover:underline">
        {decisionCount === undefined ? "Decisions" : `${decisionCount} ${decisionCount === 1 ? "decision" : "decisions"}`}
        <ArrowRightIcon size={12} />
      </button>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={onRisksOpen}
        className={`flex items-center gap-1 hover:underline ${riskCount ? "text-[#e3b341]" : "text-accent-fg"}`}
      >
        {riskCount ? `${riskCount} ${riskCount === 1 ? "risk" : "risks"} to look at` : "Risks"}
        <ArrowRightIcon size={12} />
      </button>
    </p>
  );
}

// The parts of the feature as a board, from what the user sees on the left to where data is kept on the right.
function FeatureMap({
  parts,
  openableFilePaths,
  onFileOpen,
}: {
  parts: readonly FeaturePart[];
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
}) {
  const columns = FEATURE_MAP_COLUMNS.map((featureMapColumn) => ({
    ...featureMapColumn,
    parts: parts.filter((featurePart) => featureMapColumn.kinds.includes(featurePart.kind)),
  })).filter((featureMapColumn) => featureMapColumn.parts.length > 0);

  return (
    <div className="grid gap-x-4 gap-y-6" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
      {columns.map((featureMapColumn) => {
        const { Icon } = LAYER_STYLES[featureMapColumn.layer];
        return (
          <div key={featureMapColumn.title} className="min-w-0">
            <p className="mb-2 flex items-center gap-1.5 border-b border-border-muted pb-2 text-xs font-medium text-fg-muted">
              <Icon size={13} />
              {featureMapColumn.title}
              <span className="ml-auto tabular-nums">{featureMapColumn.parts.length}</span>
            </p>
            <ul className="space-y-2">
              {featureMapColumn.parts.map((featurePart) => (
                <FeaturePartTile
                  key={featurePart.name}
                  featurePart={featurePart}
                  openableFilePaths={openableFilePaths}
                  onFileOpen={onFileOpen}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

function FeaturePartTile({
  featurePart,
  openableFilePaths,
  onFileOpen,
}: {
  featurePart: FeaturePart;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isExisting = featurePart.status === "unchanged";
  return (
    <li className={`rounded-md border ${isExisting ? "border-dashed border-border-muted" : "border-border-default bg-canvas-subtle/50"}`}>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        title={`${featurePart.name} · ${FEATURE_PART_KIND_LABELS[featurePart.kind]}`}
        className="block w-full px-3 py-2 text-left hover:bg-canvas-subtle"
      >
        <span className="flex items-center gap-2">
          <StatusDot status={featurePart.status} />
          <span className={`min-w-0 flex-1 truncate font-mono text-[13px] ${isExisting ? "text-fg-muted" : "text-gray-100"}`}>
            {featurePart.name}
          </span>
        </span>
        <span className={`mt-1 block pl-3.5 text-xs leading-5 text-fg-muted ${isExpanded ? "" : "line-clamp-2"}`}>
          {featurePart.description}
        </span>
      </button>
      {isExpanded && featurePart.paths.length > 0 && (
        <div className="flex flex-wrap gap-1 px-3 pb-2 pl-6">
          {featurePart.paths.map((filePath) => (
            <FileChip key={filePath} filePath={filePath} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
          ))}
        </div>
      )}
    </li>
  );
}
