import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";

// A result counts only while its diff hash matches the file's current diff; Refresh can make it outdated.
export function matchTriageToChangedFiles(changedFiles: readonly ChangedFile[], triagedFiles: readonly TriagedFile[]) {
  const currentDiffHashByPath = new Map(changedFiles.map((changedFile) => [changedFile.path, changedFile.diffHash]));
  const currentTriagedFiles = triagedFiles.filter(
    (triagedFile) =>
      currentDiffHashByPath.has(triagedFile.path) && currentDiffHashByPath.get(triagedFile.path) === triagedFile.diffHash,
  );
  const triagedFileByPath = new Map(currentTriagedFiles.map((triagedFile) => [triagedFile.path, triagedFile]));
  const untriagedChangedFiles = changedFiles.filter((changedFile) => !triagedFileByPath.has(changedFile.path));
  return { currentTriagedFiles, triagedFileByPath, untriagedChangedFiles };
}
