import { useMemo, useState } from "react";
import type { ChangedFile, DiffKind, FileAgentContext, TriagedFile } from "@reviewdesk/shared";
import { WhyThisChanged } from "../agentContext/WhyThisChanged";
import { useFileDiffQuery } from "../api/useFileDiffQuery";
import { DiffTable, type DiffViewMode } from "../diff/DiffTable";
import { findHighlightLanguageForPath } from "../diff/highlightCodeLine";
import { parseUnifiedDiff } from "../diff/parseUnifiedDiff";
import { StageButton } from "../staging/StageButton";
import { TriageReasoning } from "../triage/TriageReasoning";
import { ChangeKindIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, CopyIcon } from "../ui/icons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useStoredChoice } from "../ui/useStoredChoice";

export const NON_TEXT_DIFF_MESSAGES: Record<Exclude<DiffKind, "text">, string> = {
  binary: "Binary file not shown.",
  excluded: "Not shown: this path matches the secrets denylist, so its content is never read or sent anywhere.",
  "too-large": "Large diff not shown.",
  unreadable: "This file couldn't be read. It may have been deleted or locked since the last refresh.",
};

export const DIFF_VIEW_MODES: readonly DiffViewMode[] = ["unified", "split"];
const DIFFSTAT_BLOCK_COUNT = 5;

type DiffTabProps = {
  selectedChangedFile: ChangedFile | undefined;
  selectedTriagedFile: TriagedFile | undefined;
  hasTriageRun: boolean;
  selectedFileAgentContext: FileAgentContext | undefined;
  hasAgentHistory: boolean;
  isStagingPending: boolean;
  onStagedChange: (filePath: string, isStaged: boolean) => void;
};

export function DiffTab({
  selectedChangedFile,
  selectedTriagedFile,
  hasTriageRun,
  selectedFileAgentContext,
  hasAgentHistory,
  isStagingPending,
  onStagedChange,
}: DiffTabProps) {
  const [diffViewMode, setDiffViewMode] = useStoredChoice<DiffViewMode>("reviewdesk.diffViewMode", DIFF_VIEW_MODES, "unified");

  if (!selectedChangedFile) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <p className="text-fg-muted">Select a file to see its changes.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4 p-4">
      <div className="overflow-hidden rounded-md border border-border-default">
        {hasAgentHistory && (
          <div className="border-b border-border-default">
            <WhyThisChanged key={`why-this-changed:${selectedChangedFile.path}`} fileAgentContext={selectedFileAgentContext} />
          </div>
        )}
        <TriageReasoning triagedFile={selectedTriagedFile} hasTriageRun={hasTriageRun} />
      </div>
      <FileBox
        key={selectedChangedFile.path}
        changedFile={selectedChangedFile}
        diffViewMode={diffViewMode}
        onDiffViewModeChange={setDiffViewMode}
        isStagingPending={isStagingPending}
        onStagedChange={(isStaged) => onStagedChange(selectedChangedFile.path, isStaged)}
      />
    </div>
  );
}

type FileBoxProps = {
  changedFile: ChangedFile;
  diffViewMode: DiffViewMode;
  onDiffViewModeChange: (diffViewMode: DiffViewMode) => void;
  isStagingPending: boolean;
  onStagedChange: (isStaged: boolean) => void;
};

// One file as GitHub shows it in a pull request: a sticky header over the diff, which folds away when staged.
function FileBox({ changedFile, diffViewMode, onDiffViewModeChange, isStagingPending, onStagedChange }: FileBoxProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  function changeStaged(isStaged: boolean) {
    setIsCollapsed(isStaged);
    onStagedChange(isStaged);
  }

  return (
    <div className="rounded-md border border-border-default">
      <div className="sticky top-0 z-10 flex items-center gap-2 rounded-t-md border-b border-border-default bg-canvas-subtle px-2 py-1.5">
        <button
          type="button"
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? "Show diff" : "Hide diff"}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-gray-800 hover:text-gray-100"
        >
          {isCollapsed ? <ChevronRightIcon /> : <ChevronDownIcon />}
        </button>
        <ChangeKindIcon changeKind={changedFile.changeKind} />
        <Diffstat additions={changedFile.additions} deletions={changedFile.deletions} />
        <p className="min-w-0 truncate font-mono text-xs text-gray-100" title={changedFile.path}>
          {changedFile.previousPath && <span className="text-fg-muted">{changedFile.previousPath} → </span>}
          {changedFile.path}
        </p>
        <CopyPathButton filePath={changedFile.path} />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <SegmentedControl
            ariaLabel="Diff layout"
            value={diffViewMode}
            onChange={onDiffViewModeChange}
            options={[
              { value: "unified", label: "Unified", title: "Show old and new lines in one column" },
              { value: "split", label: "Split", title: "Show old and new lines side by side" },
            ]}
          />
          <StageButton stagingState={changedFile.stagingState} isPending={isStagingPending} onStagedChange={changeStaged} />
        </div>
      </div>
      {!isCollapsed && <FileDiff changedFile={changedFile} diffViewMode={diffViewMode} />}
    </div>
  );
}

// GitHub's five-block bar next to the line counts: the share of added and deleted lines.
export function Diffstat({ additions, deletions }: { additions: number; deletions: number }) {
  const changedLineCount = additions + deletions;
  const additionBlockCount = changedLineCount === 0 ? 0 : Math.round((additions / changedLineCount) * DIFFSTAT_BLOCK_COUNT);
  const deletionBlockCount = changedLineCount === 0 ? 0 : DIFFSTAT_BLOCK_COUNT - additionBlockCount;
  return (
    <span className="flex shrink-0 items-center gap-1.5 font-mono text-xs" title={`${additions} additions, ${deletions} deletions`}>
      <span className="text-success-fg">+{additions}</span>
      <span className="text-danger-fg">−{deletions}</span>
      <span className="flex gap-px">
        {Array.from({ length: DIFFSTAT_BLOCK_COUNT }, (_, blockIndex) => (
          <span
            key={blockIndex}
            className={`h-2 w-2 rounded-[2px] ${
              blockIndex < additionBlockCount
                ? "bg-success-fg"
                : blockIndex < additionBlockCount + deletionBlockCount
                  ? "bg-danger-fg"
                  : "bg-gray-700"
            }`}
          />
        ))}
      </span>
    </span>
  );
}

export function CopyPathButton({ filePath }: { filePath: string }) {
  const [isCopied, setIsCopied] = useState(false);

  function copyPath() {
    void navigator.clipboard.writeText(filePath).then(() => {
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1500);
    });
  }

  return (
    <button
      type="button"
      onClick={copyPath}
      title={isCopied ? "Copied" : "Copy path"}
      aria-label="Copy path"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-fg-muted hover:bg-gray-800 hover:text-gray-100"
    >
      {isCopied ? <CheckIcon className="text-success-fg" size={14} /> : <CopyIcon size={14} />}
    </button>
  );
}

function FileDiffMessage({ children, isError = false }: { children: string; isError?: boolean }) {
  return <p className={`px-4 py-6 text-center ${isError ? "text-danger-fg" : "text-fg-muted"}`}>{children}</p>;
}

function FileDiff({ changedFile, diffViewMode }: { changedFile: ChangedFile; diffViewMode: DiffViewMode }) {
  const fileDiffQuery = useFileDiffQuery(changedFile);
  const diffText = fileDiffQuery.data?.diffText ?? "";
  const hunks = useMemo(() => parseUnifiedDiff(diffText), [diffText]);

  if (changedFile.diffKind !== "text") return <FileDiffMessage>{NON_TEXT_DIFF_MESSAGES[changedFile.diffKind]}</FileDiffMessage>;
  if (fileDiffQuery.isPending) return <FileDiffMessage>Loading diff…</FileDiffMessage>;
  if (fileDiffQuery.isError) return <FileDiffMessage isError>{fileDiffQuery.error.message}</FileDiffMessage>;
  if (hunks.length === 0) return <FileDiffMessage>No content changes, for example a mode-only change.</FileDiffMessage>;

  return (
    <div className="overflow-hidden rounded-b-md">
      <DiffTable hunks={hunks} languageName={findHighlightLanguageForPath(changedFile.path)} diffViewMode={diffViewMode} />
    </div>
  );
}
