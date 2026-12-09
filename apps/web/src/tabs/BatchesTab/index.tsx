import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { formatTimeAgo } from "../../agentContext/formatTimeAgo";
import type { ReviewBatchesState } from "../../api/useReviewBatches";
import { RunProgress } from "../../bigPicture/RunProgress";
import { AlertIcon } from "../../ui/icons";
import { BatchCard, BatchFileRow } from "./BatchCard";
import { buildBatchesView, type BatchesView } from "./buildBatchesView";
import { findNextReviewStop } from "./findNextReviewStop";

function findStagingState(batchesView: BatchesView, filePath: string) {
  const fileViews = [
    ...batchesView.sections.flatMap((section) => section.batches.flatMap((batchView) => batchView.files)),
    ...batchesView.unbatchedFiles,
  ];
  return fileViews.find((fileView) => fileView.path === filePath)?.stagingState;
}

type BatchesTabProps = {
  reviewBatches: ReviewBatchesState;
  changedFiles: readonly ChangedFile[];
  triagedFileByPath: ReadonlyMap<string, TriagedFile>;
  hasTriageRun: boolean;
  selectedFilePath: string | undefined;
  isStagingPending: boolean;
  onFileOpen: (filePath: string) => void;
  onStagedChange: (paths: readonly string[], isStaged: boolean) => void;
};

// Files › Batches: everything built at once, split into small features to review one at a time, by section.
export function BatchesTab({ reviewBatches, changedFiles, triagedFileByPath, hasTriageRun, ...fileActions }: BatchesTabProps) {
  const { reviewBatchesRun, running, errorMessage, isLoading, startReviewBatches } = reviewBatches;
  const batchesView = useMemo(
    () => (reviewBatchesRun ? buildBatchesView({ reviewBatchesRun, changedFiles, triagedFileByPath }) : undefined),
    [reviewBatchesRun, changedFiles, triagedFileByPath],
  );
  const fileCount = running?.fileCount ?? changedFiles.length;

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border-muted px-4 py-2.5 text-xs text-fg-muted">
        {batchesView && reviewBatchesRun && (
          <>
            <span>
              {batchesView.doneBatchCount} of {batchesView.batchCount} {batchesView.batchCount === 1 ? "batch" : "batches"} done
            </span>
            <span
              title={reviewBatchesRun.isFromCache ? undefined : `${Math.round(reviewBatchesRun.durationMilliseconds / 1000)} s · $${reviewBatchesRun.costUsd.toFixed(2)}`}
            >
              Made {formatTimeAgo(reviewBatchesRun.generatedAt)}
            </span>
          </>
        )}
        {!hasTriageRun && batchesView && <span>Run triage to see which batches are must-read.</span>}
        <button
          type="button"
          onClick={startReviewBatches}
          disabled={running !== undefined || changedFiles.length === 0}
          className={`ml-auto flex h-7 shrink-0 items-center rounded-md border px-3 text-xs font-medium disabled:opacity-50 ${
            reviewBatchesRun
              ? "border-border-default text-gray-200 hover:bg-canvas-subtle"
              : "border-white/10 bg-primary-button text-white hover:bg-primary-button-hover"
          }`}
        >
          {running ? "Making batches…" : reviewBatchesRun ? "Make again" : "Make batches"}
        </button>
      </div>

      {running && (
        <RunProgress
          runProgress={running}
          progressMessage={`Claude is reading the ${fileCount} changed ${fileCount === 1 ? "file" : "files"} and what you asked for, and splitting them into features.`}
          usualDurationMilliseconds={reviewBatchesRun && !reviewBatchesRun.isFromCache ? reviewBatchesRun.durationMilliseconds : undefined}
        />
      )}
      {errorMessage && <p className="mx-4 mt-4 rounded-md border border-danger-fg/40 bg-danger-fg/10 px-4 py-2 text-gray-100">{errorMessage}</p>}

      {batchesView ? (
        <BatchesList key={reviewBatchesRun?.generatedAt} batchesView={batchesView} onRemake={startReviewBatches} isRunning={running !== undefined} {...fileActions} />
      ) : (
        !isLoading &&
        !running && (
          <div className="max-w-xl space-y-2 p-6 text-gray-300">
            <p>
              When many features are built at once, their files end up mixed together. Batches splits them into small features,
              grouped by section, so you can review one feature at a time.
            </p>
            <p className="text-fg-muted">
              One Claude run reads the {changedFiles.length} changed {changedFiles.length === 1 ? "file" : "files"}, what you asked
              Claude Code for, and which files import each other. A file can be in several batches; once you stage it, it shows
              staged in all of them.
            </p>
          </div>
        )
      )}
    </div>
  );
}

type BatchesListProps = {
  batchesView: BatchesView;
  isRunning: boolean;
  onRemake: () => void;
  selectedFilePath: string | undefined;
  isStagingPending: boolean;
  onFileOpen: (filePath: string) => void;
  onStagedChange: (paths: readonly string[], isStaged: boolean) => void;
};

function BatchesList({ batchesView, isRunning, onRemake, ...fileActions }: BatchesListProps) {
  const { selectedFilePath, onFileOpen, onStagedChange } = fileActions;
  const batches = batchesView.sections.flatMap((section) => section.batches);
  // The first batch not yet done starts open; after that the reviewer decides, and staging moves review on.
  const [openBatchIds, setOpenBatchIds] = useState<ReadonlySet<string>>(() => {
    const firstOpenBatch = batches.find((batchView) => batchView.status !== "done");
    return new Set(firstOpenBatch ? [firstOpenBatch.id] : []);
  });
  // The batch the reviewer is working through: a file can be in several, and review goes on in the one it was opened from.
  const [activeBatchId, setActiveBatchId] = useState<string | undefined>(() => [...openBatchIds][0]);

  function changeBatchOpen(batchId: string, isOpen: boolean) {
    setOpenBatchIds((previousIds) => {
      const nextIds = new Set(previousIds);
      if (isOpen) nextIds.add(batchId);
      else nextIds.delete(batchId);
      return nextIds;
    });
  }

  function openFileFrom(batchId: string | undefined, filePath: string) {
    setActiveBatchId(batchId);
    onFileOpen(filePath);
  }

  // After staging, open the next file to review: the next one in the same batch, or once the batch is done, close it and
  // open the next batch at its first file.
  function moveOnAfterStaging(fromBatchId: string | undefined, stagedPaths: readonly string[]) {
    const nextStop = findNextReviewStop({
      batchesView,
      fromBatchId,
      fromFilePath: stagedPaths.length === 1 ? stagedPaths[0] : undefined,
      justStagedPaths: new Set(stagedPaths),
    });
    if (!nextStop) return;
    setOpenBatchIds((previousIds) => {
      const nextIds = new Set(previousIds);
      if (fromBatchId !== undefined && nextStop.batchId !== fromBatchId) nextIds.delete(fromBatchId);
      if (nextStop.batchId !== undefined) nextIds.add(nextStop.batchId);
      return nextIds;
    });
    openFileFrom(nextStop.batchId, nextStop.filePath);
  }

  function stageFrom(batchId: string | undefined, paths: readonly string[], isStaged: boolean) {
    onStagedChange(paths, isStaged);
    if (isStaged) moveOnAfterStaging(batchId, paths);
  }

  // Staged from the panel beside the list: once Git shows the open file staged, move on the same way.
  const selectedFileStagingState = selectedFilePath === undefined ? undefined : findStagingState(batchesView, selectedFilePath);
  const previousSelectedFileRef = useRef<{ path: string | undefined; stagingState: string | undefined }>({ path: selectedFilePath, stagingState: selectedFileStagingState });
  useEffect(() => {
    const previousSelectedFile = previousSelectedFileRef.current;
    previousSelectedFileRef.current = { path: selectedFilePath, stagingState: selectedFileStagingState };
    if (selectedFilePath === undefined || previousSelectedFile.path !== selectedFilePath) return;
    if (previousSelectedFile.stagingState === "staged" || selectedFileStagingState !== "staged") return;
    const isInBatch = (batchId: string | undefined) =>
      batches.some((batchView) => batchView.id === batchId && batchView.files.some((fileView) => fileView.path === selectedFilePath));
    const fromBatchId = isInBatch(activeBatchId)
      ? activeBatchId
      : batches.find((batchView) => openBatchIds.has(batchView.id) && isInBatch(batchView.id))?.id ?? batches.find((batchView) => isInBatch(batchView.id))?.id;
    moveOnAfterStaging(fromBatchId, [selectedFilePath]);
    // Only a change in the open file's staging moves review on, so the other values are read, not watched.
  }, [selectedFilePath, selectedFileStagingState]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4">
      {batchesView.changedSinceCount > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-attention-fg/40 bg-attention-fg/10 px-4 py-2 text-sm text-gray-100">
          <AlertIcon size={14} className="text-attention-fg" />
          {batchesView.changedSinceCount} {batchesView.changedSinceCount === 1 ? "file has" : "files have"} changed since the batches were made.
          <button type="button" onClick={onRemake} disabled={isRunning} className="text-accent-fg hover:underline disabled:opacity-50">
            Make them again
          </button>
        </p>
      )}

      {batchesView.sections.map((sectionView) => (
        <section key={sectionView.id} className="space-y-2">
          <header className="flex items-baseline gap-3">
            <h2 className="font-semibold text-gray-100">{sectionView.title}</h2>
            <span className="text-xs text-fg-muted">
              {sectionView.doneBatchCount} of {sectionView.batches.length} done
            </span>
          </header>
          <ul className="space-y-2">
            {sectionView.batches.map((batchView) => (
              <BatchCard
                key={batchView.id}
                batchView={batchView}
                isOpen={openBatchIds.has(batchView.id)}
                onOpenChange={(isOpen) => changeBatchOpen(batchView.id, isOpen)}
                {...fileActions}
                onFileOpen={(filePath) => openFileFrom(batchView.id, filePath)}
                onStagedChange={(paths, isStaged) => stageFrom(batchView.id, paths, isStaged)}
              />
            ))}
          </ul>
        </section>
      ))}

      {batchesView.unbatchedFiles.length > 0 && (
        <section className="space-y-2">
          <header className="flex items-baseline gap-3">
            <h2 className="font-semibold text-gray-100">Not in a batch</h2>
            <span className="text-xs text-fg-muted">Left out by Claude, or changed for the first time since the batches were made</span>
          </header>
          <ol className="overflow-hidden rounded-md border border-border-muted">
            {batchesView.unbatchedFiles.map((fileView) => (
              <BatchFileRow
                key={fileView.path}
                fileView={fileView}
                {...fileActions}
                onFileOpen={(filePath) => openFileFrom(undefined, filePath)}
                onStagedChange={(paths, isStaged) => stageFrom(undefined, paths, isStaged)}
              />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
