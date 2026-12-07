import type { ChangedFile, ReviewState } from "@reviewdesk/shared";

// A tick counts only while the stored diff hash is the file's current one; an edit makes it unreviewed again.
export function findReviewedFilePaths(changedFiles: readonly ChangedFile[], reviewState: ReviewState | undefined) {
  const reviewedDiffHashByPath = new Map(Object.entries(reviewState?.reviewedDiffHashByPath ?? {}));
  return new Set(
    changedFiles
      .filter(
        (changedFile) =>
          reviewedDiffHashByPath.has(changedFile.path) &&
          reviewedDiffHashByPath.get(changedFile.path) === changedFile.diffHash,
      )
      .map((changedFile) => changedFile.path),
  );
}
