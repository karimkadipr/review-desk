import type { ChangedFile, ReviewBatch, ReviewBatchesRunResponse, ReviewBatchSection, StagingState, TriagedFile } from "@reviewdesk/shared";
import { findScoreTier } from "../../triage/findScoreTier";

export type BatchFileView = {
  path: string;
  role: string;
  score: number | null;
  // Undefined when the file is no longer changed (committed or reverted since): nothing left to review in it.
  stagingState: StagingState | undefined;
  isChangedSince: boolean;
  // The other batches the file is in, by title.
  otherBatchTitles: string[];
};

export type BatchStatus = "done" | "started" | "not-started";

export type BatchView = Omit<ReviewBatch, "files"> & {
  // Every file, in reading order: low-scored ones keep their place, so the story of the feature reads straight through.
  files: BatchFileView[];
  isMustRead: boolean;
  status: BatchStatus;
  stagedFileCount: number;
  // Still changed and not staged: what "Stage batch" stages.
  unstagedFilePaths: string[];
};

export type SectionView = Omit<ReviewBatchSection, "batches"> & { batches: BatchView[]; doneBatchCount: number };

export type BatchesView = {
  sections: SectionView[];
  // Changed files in no batch: left out by Claude, or changed for the first time since the batches were made.
  unbatchedFiles: BatchFileView[];
  changedSinceCount: number;
  batchCount: number;
  doneBatchCount: number;
};

type BuildBatchesViewInput = {
  reviewBatchesRun: ReviewBatchesRunResponse;
  changedFiles: readonly ChangedFile[];
  triagedFileByPath: ReadonlyMap<string, TriagedFile>;
};

// The batches as the reviewer works through them: what each file scored in triage, which are staged (staging is how a
// file is marked reviewed, so a file staged in one batch shows staged in all), and what changed since they were made.
export function buildBatchesView({ reviewBatchesRun, changedFiles, triagedFileByPath }: BuildBatchesViewInput): BatchesView {
  const changedFileByPath = new Map(changedFiles.map((changedFile) => [changedFile.path, changedFile]));
  const batchTitlesByPath = new Map<string, string[]>();
  reviewBatchesRun.sections.forEach((section) =>
    section.batches.forEach((batch) =>
      batch.files.forEach((batchFile) => batchTitlesByPath.set(batchFile.path, [...(batchTitlesByPath.get(batchFile.path) ?? []), batch.title])),
    ),
  );

  function buildFileView(filePath: string, role: string, batchTitle: string | undefined): BatchFileView {
    const changedFile = changedFileByPath.get(filePath);
    const runDiffHash = reviewBatchesRun.diffHashByPath[filePath];
    const batchTitles = batchTitlesByPath.get(filePath) ?? [];
    return {
      path: filePath,
      role,
      score: triagedFileByPath.get(filePath)?.score ?? null,
      stagingState: changedFile?.stagingState,
      isChangedSince: changedFile !== undefined && (runDiffHash === undefined || runDiffHash !== changedFile.diffHash),
      otherBatchTitles: batchTitles.filter((otherTitle, titleIndex) => otherTitle !== batchTitle && batchTitles.indexOf(otherTitle) === titleIndex),
    };
  }

  // In the order the server gives (the order the work was asked for): triage and staging never move a batch or a file.
  const sections = reviewBatchesRun.sections.map((section) => {
      const batches = section.batches.map((batch): BatchView => {
          const fileViews = batch.files.map((batchFile) => buildFileView(batchFile.path, batchFile.role, batch.title));
          const stillChangedFiles = fileViews.filter((fileView) => fileView.stagingState !== undefined);
          const stagedFileCount = stillChangedFiles.filter((fileView) => fileView.stagingState === "staged").length;
          // A batch whose files were all committed or reverted has nothing left to review.
          const status: BatchStatus =
            stagedFileCount === stillChangedFiles.length ? "done" : stagedFileCount > 0 || stillChangedFiles.some((fileView) => fileView.stagingState === "partially-staged") ? "started" : "not-started";
          return {
            ...batch,
            files: fileViews,
            isMustRead: fileViews.some((fileView) => findScoreTier(fileView.score) === "must-read"),
            status,
            stagedFileCount,
            unstagedFilePaths: stillChangedFiles.filter((fileView) => fileView.stagingState !== "staged").map((fileView) => fileView.path),
          };
        });
      return {
        ...section,
        batches,
        doneBatchCount: batches.filter((batch) => batch.status === "done").length,
      };
    });

  const unbatchedPaths = [
    ...reviewBatchesRun.unbatchedFilePaths.filter((filePath) => changedFileByPath.has(filePath)),
    ...changedFiles.map((changedFile) => changedFile.path).filter((filePath) => !batchTitlesByPath.has(filePath) && !reviewBatchesRun.unbatchedFilePaths.includes(filePath)),
  ];
  const changedSincePaths = new Set(
    changedFiles
      .filter((changedFile) => reviewBatchesRun.diffHashByPath[changedFile.path] !== changedFile.diffHash || !(changedFile.path in reviewBatchesRun.diffHashByPath))
      .map((changedFile) => changedFile.path),
  );
  const allBatches = sections.flatMap((section) => section.batches);
  return {
    sections,
    unbatchedFiles: unbatchedPaths.map((filePath) => buildFileView(filePath, "", undefined)),
    changedSinceCount: changedSincePaths.size,
    batchCount: allBatches.length,
    doneBatchCount: allBatches.filter((batch) => batch.status === "done").length,
  };
}
