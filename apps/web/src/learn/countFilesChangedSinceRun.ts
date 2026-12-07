import type { ChangedFile } from "@reviewdesk/shared";

// Files added, removed or edited since the run, so the tab can say the briefing is out of date.
export function countFilesChangedSinceRun(
  diffHashByPathAtRun: Readonly<Record<string, string | null>>,
  changedFiles: readonly ChangedFile[],
) {
  const currentPaths = new Set(changedFiles.map((changedFile) => changedFile.path));
  const editedOrAddedCount = changedFiles.filter(
    (changedFile) =>
      !Object.hasOwn(diffHashByPathAtRun, changedFile.path) || diffHashByPathAtRun[changedFile.path] !== changedFile.diffHash,
  ).length;
  const removedCount = Object.keys(diffHashByPathAtRun).filter((filePath) => !currentPaths.has(filePath)).length;
  return editedOrAddedCount + removedCount;
}
