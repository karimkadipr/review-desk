import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";

// Files changed since the run come first (nobody has a score for them yet), then highest score, unscored last.
export function sortChangedFilesByTriage(
  changedFiles: readonly ChangedFile[],
  triagedFileByPath: ReadonlyMap<string, TriagedFile>,
) {
  function findSortRank(changedFile: ChangedFile) {
    const triagedFile = triagedFileByPath.get(changedFile.path);
    if (!triagedFile) return 11;
    return triagedFile.score ?? 0;
  }
  return [...changedFiles].sort((firstFile, secondFile) => {
    const rankDifference = findSortRank(secondFile) - findSortRank(firstFile);
    if (rankDifference !== 0) return rankDifference;
    return firstFile.path < secondFile.path ? -1 : firstFile.path > secondFile.path ? 1 : 0;
  });
}
