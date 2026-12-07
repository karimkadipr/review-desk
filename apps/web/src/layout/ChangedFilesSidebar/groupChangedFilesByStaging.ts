import type { ChangedFile } from "@reviewdesk/shared";

// As in VS Code, a partly staged file is listed in both groups: its staged part and its part only on disk.
export function groupChangedFilesByStaging(
  changedFiles: readonly ChangedFile[],
) {
  return {
    stagedFiles: changedFiles.filter(
      (changedFile) => changedFile.stagingState !== "unstaged",
    ),
    unstagedFiles: changedFiles.filter(
      (changedFile) => changedFile.stagingState !== "staged",
    ),
  };
}
