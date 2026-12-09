import path from "node:path";
import { MAXIMUM_DIFF_CHARACTERS } from "./constants";
import { buildUntrackedFileChange } from "./buildUntrackedFileChange";
import { hashContent } from "./hashContent";
import { hashFileMetadata } from "./hashFileMetadata";
import { isSecretPath } from "./isSecretPath";
import { listTrackedChanges } from "./listTrackedChanges";
import { readTrackedFileDiffs } from "./readTrackedFileDiffs";
import { findStagingState, readStagingPaths } from "./staging";
import type { OpenedRepository, TrackedChange, WorkingTreeChange, WorkingTreeChangeBeforeStaging } from "./types";
import { withOnlyPaths } from "./withOnlyPaths";

// onlyPaths reads just those files: after staging a few, re-reading all of a large change set would take seconds.
export async function readWorkingTreeChanges(repository: OpenedRepository, onlyPaths?: readonly string[]): Promise<WorkingTreeChange[]> {
  if (onlyPaths?.length === 0) return [];
  const [trackedChanges, untrackedFilePaths, stagingPaths] = await Promise.all([
    listTrackedChanges(repository, onlyPaths),
    listUntrackedFilePaths(repository, onlyPaths),
    readStagingPaths(repository, onlyPaths),
  ]);

  // After `git rm --cached`, a file is both deleted from Git and untracked on disk; list it once, as the deletion.
  const trackedPaths = new Set(trackedChanges.map((trackedChange) => trackedChange.path));
  const untrackedOnlyFilePaths = untrackedFilePaths.filter((untrackedFilePath) => !trackedPaths.has(untrackedFilePath));
  const diffableTrackedChanges = trackedChanges.filter((trackedChange) => !isSecretTrackedChange(trackedChange));
  const trackedDiffTextsByPath = await readTrackedFileDiffs(repository, diffableTrackedChanges);
  const trackedWorkingTreeChanges = await Promise.all(
    trackedChanges.map((trackedChange) =>
      toTrackedWorkingTreeChange(repository, trackedChange, trackedDiffTextsByPath.get(trackedChange.path)),
    ),
  );

  const untrackedWorkingTreeChanges = await Promise.all(
    untrackedOnlyFilePaths.map((untrackedFilePath) =>
      isSecretPath(untrackedFilePath)
        ? toExcludedUntrackedChange(repository, untrackedFilePath)
        : buildUntrackedFileChange(repository.repositoryRootPath, untrackedFilePath),
    ),
  );

  return [...trackedWorkingTreeChanges, ...untrackedWorkingTreeChanges]
    .map((workingTreeChange) => ({
      ...workingTreeChange,
      stagingState: findStagingState(
        {
          path: workingTreeChange.path,
          previousPath: workingTreeChange.previousPath,
          isUntracked: workingTreeChange.changeKind === "untracked",
        },
        stagingPaths,
      ),
    }))
    .sort(
    (firstChange, secondChange) => (firstChange.path < secondChange.path ? -1 : 1),
  );
}

async function listUntrackedFilePaths(repository: OpenedRepository, onlyPaths: readonly string[] | undefined) {
  const untrackedOutput = await repository.git.raw(withOnlyPaths(["ls-files", "--others", "--exclude-standard", "-z"], onlyPaths));
  // A nested repository is listed as "folder/"; its files belong to that repository, not this one.
  return untrackedOutput.split("\0").filter((untrackedPath) => untrackedPath !== "" && !untrackedPath.endsWith("/"));
}

function isSecretTrackedChange(trackedChange: TrackedChange) {
  return (
    isSecretPath(trackedChange.path) ||
    (trackedChange.previousPath !== null && isSecretPath(trackedChange.previousPath))
  );
}

async function toTrackedWorkingTreeChange(
  repository: OpenedRepository,
  trackedChange: TrackedChange,
  diffText: string | undefined,
): Promise<WorkingTreeChangeBeforeStaging> {
  const { isBinary, ...changedFileFields } = trackedChange;
  if (isSecretTrackedChange(trackedChange)) {
    const diffHash = await hashFileMetadata(path.join(repository.repositoryRootPath, trackedChange.path));
    return { ...changedFileFields, diffKind: "excluded", diffHash, diffText: null };
  }

  const fullDiffText = diffText ?? "";
  const diffHash = hashContent(fullDiffText);
  if (isBinary) return { ...changedFileFields, diffKind: "binary", diffHash, diffText: null };
  if (fullDiffText.length > MAXIMUM_DIFF_CHARACTERS) {
    return { ...changedFileFields, diffKind: "too-large", diffHash, diffText: null };
  }
  return { ...changedFileFields, diffKind: "text", diffHash, diffText: fullDiffText };
}

async function toExcludedUntrackedChange(
  repository: OpenedRepository,
  untrackedFilePath: string,
): Promise<WorkingTreeChangeBeforeStaging> {
  return {
    path: untrackedFilePath,
    previousPath: null,
    changeKind: "untracked",
    diffKind: "excluded",
    additions: 0,
    deletions: 0,
    diffHash: await hashFileMetadata(path.join(repository.repositoryRootPath, untrackedFilePath)),
    diffText: null,
  };
}
