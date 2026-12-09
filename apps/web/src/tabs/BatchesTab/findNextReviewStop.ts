import type { BatchesView, BatchFileView } from "./buildBatchesView";

export type ReviewStop = {
  // The batch to open, or undefined for the "Not in a batch" files.
  batchId: string | undefined;
  filePath: string;
};

type FindNextReviewStopInput = {
  batchesView: BatchesView;
  // Where the reviewer was: the batch (undefined for "Not in a batch") and the file just staged, if it was one file.
  fromBatchId: string | undefined;
  fromFilePath: string | undefined;
  // Staged a moment ago: Git hasn't answered yet, so the view still shows them unstaged.
  justStagedPaths: ReadonlySet<string>;
};

function isLeftToReview(fileView: BatchFileView, justStagedPaths: ReadonlySet<string>) {
  return fileView.stagingState !== undefined && fileView.stagingState !== "staged" && !justStagedPaths.has(fileView.path);
}

// The next file still to review after the one at fromFilePath, wrapping round to the ones skipped before it.
function findNextFileIn(fileViews: readonly BatchFileView[], fromFilePath: string | undefined, justStagedPaths: ReadonlySet<string>) {
  const fromIndex = fromFilePath === undefined ? -1 : fileViews.findIndex((fileView) => fileView.path === fromFilePath);
  const inOrder = [...fileViews.slice(fromIndex + 1), ...fileViews.slice(0, fromIndex + 1)];
  return inOrder.find((fileView) => isLeftToReview(fileView, justStagedPaths))?.path;
}

// After staging, where review goes next: the next file of the same batch, else the first file of the next batch not
// done (in the order shown, wrapping round), else a file in no batch. Undefined when everything is staged.
export function findNextReviewStop({ batchesView, fromBatchId, fromFilePath, justStagedPaths }: FindNextReviewStopInput): ReviewStop | undefined {
  const batches = batchesView.sections.flatMap((sectionView) => sectionView.batches);
  const fromBatchIndex = batches.findIndex((batchView) => batchView.id === fromBatchId);
  const fromBatch = batches[fromBatchIndex];

  const fromFiles = fromBatch ? fromBatch.files : batchesView.unbatchedFiles;
  const nextFileInSameGroup = findNextFileIn(fromFiles, fromFilePath, justStagedPaths);
  if (nextFileInSameGroup !== undefined) return { batchId: fromBatchIndex === -1 ? undefined : fromBatchId, filePath: nextFileInSameGroup };

  const batchesAfter = [...batches.slice(fromBatchIndex + 1), ...batches.slice(0, Math.max(fromBatchIndex, 0))];
  for (const batchView of batchesAfter) {
    const firstFilePath = findNextFileIn(batchView.files, undefined, justStagedPaths);
    if (firstFilePath !== undefined) return { batchId: batchView.id, filePath: firstFilePath };
  }
  if (fromBatchIndex === -1) return undefined;
  const unbatchedFilePath = findNextFileIn(batchesView.unbatchedFiles, undefined, justStagedPaths);
  return unbatchedFilePath === undefined ? undefined : { batchId: undefined, filePath: unbatchedFilePath };
}
