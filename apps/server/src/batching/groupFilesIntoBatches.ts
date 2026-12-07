import { DEFAULT_BATCH_CHARACTER_BUDGET, MAXIMUM_FILES_PER_BATCH } from "./constants";

type BatchableFile = {
  path: string;
  diffText: string;
};

type GroupFilesIntoBatchesOptions = {
  batchCharacterBudget?: number;
  maximumFilesPerBatch?: number;
};

// Keeps the input order, so files of one folder tend to land in the same batch.
export function groupFilesIntoBatches<BatchedFile extends BatchableFile>(
  files: readonly BatchedFile[],
  {
    batchCharacterBudget = DEFAULT_BATCH_CHARACTER_BUDGET,
    maximumFilesPerBatch = MAXIMUM_FILES_PER_BATCH,
  }: GroupFilesIntoBatchesOptions = {},
): BatchedFile[][] {
  const batches: BatchedFile[][] = [];
  let currentBatch: BatchedFile[] = [];
  let currentBatchCharacterCount = 0;

  files.forEach((file) => {
    const fileCharacterCount = file.path.length + file.diffText.length;
    const isCurrentBatchFull =
      currentBatch.length >= maximumFilesPerBatch ||
      currentBatchCharacterCount + fileCharacterCount > batchCharacterBudget;
    if (currentBatch.length > 0 && isCurrentBatchFull) {
      batches.push(currentBatch);
      currentBatch = [];
      currentBatchCharacterCount = 0;
    }
    currentBatch.push(file);
    currentBatchCharacterCount += fileCharacterCount;
  });

  if (currentBatch.length > 0) {
    batches.push(currentBatch);
  }
  return batches;
}
