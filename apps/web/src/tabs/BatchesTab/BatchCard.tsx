import { useEffect, useRef } from "react";
import { formatTimeAgo } from "../../agentContext/formatTimeAgo";
import { FilePathLabel } from "../../files/FilePathLabel";
import { StageButton } from "../../staging/StageButton";
import { ScoreBadge } from "../../triage/ScoreBadge";
import { CheckIcon, ChevronDownIcon, ChevronRightIcon, CommentIcon } from "../../ui/icons";
import type { BatchFileView, BatchStatus, BatchView } from "./buildBatchesView";

type FileActions = {
  selectedFilePath: string | undefined;
  isStagingPending: boolean;
  onFileOpen: (filePath: string) => void;
  onStagedChange: (paths: readonly string[], isStaged: boolean) => void;
};

type BatchCardProps = FileActions & {
  batchView: BatchView;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

// One feature to review: closed, a line with its progress; open, what was asked for, its files in reading order, and
// a button to stage the lot once it is read.
export function BatchCard({ batchView, isOpen, onOpenChange, ...fileActions }: BatchCardProps) {
  const fileCount = batchView.files.length;
  const isDone = batchView.status === "done";

  return (
    <li className={`rounded-md border ${isOpen ? "border-border-default" : "border-border-muted"} ${isDone && !isOpen ? "opacity-60" : ""}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => onOpenChange(!isOpen)}
        className={`flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-canvas-subtle ${isOpen ? "rounded-t-md bg-canvas-subtle" : "rounded-md"}`}
      >
        {isOpen ? <ChevronDownIcon size={14} className="shrink-0 text-fg-muted" /> : <ChevronRightIcon size={14} className="shrink-0 text-fg-muted" />}
        <BatchStatusIcon status={batchView.status} />
        <span className={`min-w-0 flex-1 truncate font-medium ${isDone ? "text-gray-300" : "text-gray-100"}`}>{batchView.title}</span>
        {batchView.isMustRead && !isDone && (
          <span className="shrink-0 rounded-full border border-danger-fg/40 px-2 py-px text-xs text-danger-fg">Must read</span>
        )}
        <span className="shrink-0 text-xs text-fg-muted tabular-nums">
          {isDone ? "Done · " : batchView.stagedFileCount > 0 ? `${batchView.stagedFileCount} of ` : ""}
          {fileCount} {fileCount === 1 ? "file" : "files"}
          {!isDone && batchView.stagedFileCount > 0 && " staged"}
        </span>
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-border-muted px-3 py-3">
          {batchView.summary && <p className="leading-6 text-gray-300">{batchView.summary}</p>}
          {batchView.requests.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">You asked</p>
              {batchView.requests.map((request) => (
                <blockquote
                  key={`${request.timestamp}:${request.text.slice(0, 40)}`}
                  className="flex gap-2 rounded-md border-l-2 border-accent-fg/60 bg-canvas-subtle px-3 py-2 text-sm text-gray-200"
                >
                  <CommentIcon size={13} className="mt-1 shrink-0 text-fg-muted" />
                  <span className="min-w-0">
                    <span className="line-clamp-3 whitespace-pre-wrap" title={request.text}>
                      {request.text}
                    </span>
                    <span className="mt-0.5 block text-xs text-fg-muted">{formatTimeAgo(request.timestamp)}</span>
                  </span>
                </blockquote>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-wide text-fg-muted">Files, in reading order</p>
            <ol className="overflow-hidden rounded-md border border-border-muted">
              {batchView.files.map((fileView, fileIndex) => (
                <BatchFileRow key={fileView.path} fileView={fileView} readingNumber={fileIndex + 1} {...fileActions} />
              ))}
            </ol>
          </div>

          {batchView.unstagedFilePaths.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={fileActions.isStagingPending}
                onClick={() => fileActions.onStagedChange(batchView.unstagedFilePaths, true)}
                title="Stage every file of this batch that isn't staged yet, to mark the batch reviewed"
                className="flex h-7 items-center gap-1.5 rounded-md border border-white/10 bg-primary-button px-3 text-xs font-medium text-white hover:bg-primary-button-hover disabled:opacity-50"
              >
                <CheckIcon size={12} /> Stage batch
                <span className="text-white/70">
                  ({batchView.unstagedFilePaths.length} {batchView.unstagedFilePaths.length === 1 ? "file" : "files"})
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

type BatchFileRowProps = FileActions & { fileView: BatchFileView; readingNumber?: number };

export function BatchFileRow({ fileView, readingNumber, selectedFilePath, isStagingPending, onFileOpen, onStagedChange }: BatchFileRowProps) {
  const isNoLongerChanged = fileView.stagingState === undefined;
  const isSelected = fileView.path === selectedFilePath;
  // Review moves on by itself after staging: keep the file it moved to in sight.
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (isSelected) rowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [isSelected]);
  return (
    <li ref={rowRef} className={`group flex items-start gap-3 border-t border-border-muted px-3 py-2 first:border-t-0 ${isSelected ? "bg-selected" : "hover:bg-canvas-subtle"}`}>
      {readingNumber !== undefined && <span className="mt-0.5 w-4 shrink-0 text-right text-xs text-gray-500 tabular-nums">{readingNumber}</span>}
      <ScoreBadge score={fileView.score} />
      <button
        type="button"
        disabled={isNoLongerChanged}
        onClick={() => onFileOpen(fileView.path)}
        title={isNoLongerChanged ? "No longer changed: committed or reverted since the batches were made" : `Open the diff of ${fileView.path}`}
        className={`min-w-0 flex-1 text-left ${fileView.stagingState === "staged" || isNoLongerChanged ? "opacity-50" : ""}`}
      >
        <FilePathLabel filePath={fileView.path} fileNameClassName="font-medium text-gray-100 group-hover:underline" className="text-sm" />
        {fileView.role && <span className="mt-0.5 block text-sm text-fg-muted">{fileView.role}</span>}
        {(fileView.otherBatchTitles.length > 0 || fileView.isChangedSince || isNoLongerChanged) && (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
            {fileView.otherBatchTitles.length > 0 && <span className="text-fg-muted">Also in: {fileView.otherBatchTitles.join(", ")}</span>}
            {fileView.isChangedSince && <span className="text-attention-fg">Changed since the batches were made</span>}
            {isNoLongerChanged && <span className="text-fg-muted">No longer changed</span>}
          </span>
        )}
      </button>
      {fileView.stagingState !== undefined && (
        <StageButton
          stagingState={fileView.stagingState}
          isPending={isStagingPending}
          onStagedChange={(isStaged) => onStagedChange([fileView.path], isStaged)}
        />
      )}
    </li>
  );
}

function BatchStatusIcon({ status }: { status: BatchStatus }) {
  if (status === "done") {
    return (
      <span title="Every file is staged" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success-fg text-canvas">
        <CheckIcon size={11} />
      </span>
    );
  }
  if (status === "started") {
    return <span title="Some files are staged" className="h-4 w-4 shrink-0 rounded-full border-2 border-success-fg [background:linear-gradient(90deg,var(--color-success-fg)_50%,transparent_50%)]" />;
  }
  return <span title="Not started" className="h-4 w-4 shrink-0 rounded-full border-2 border-gray-600" />;
}
