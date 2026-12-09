import { MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL, PATHS_PER_GIT_CALL } from "./constants";
import { openRepository } from "./openRepository";
import { readWorkingTreeChanges } from "./readWorkingTreeChanges";
import type { WorkingTreeSnapshot } from "./types";

// Only Refresh (GET /api/changes) re-reads Git; diffs and triage use the snapshot the sidebar shows.
export function createWorkingTreeSnapshotStore(initialRepositoryPath: string) {
  let repositoryPath = initialRepositoryPath;
  let latestWorkingTreeSnapshot: WorkingTreeSnapshot | undefined;

  async function readFreshSnapshot(): Promise<WorkingTreeSnapshot> {
    const requestedRepositoryPath = repositoryPath;
    const repository = await openRepository(requestedRepositoryPath);
    const workingTreeChanges = await readWorkingTreeChanges(repository);
    // A switch while Git was being read wins: the old repository's snapshot is not stored.
    if (requestedRepositoryPath === repositoryPath) latestWorkingTreeSnapshot = { repository, workingTreeChanges };
    return { repository, workingTreeChanges };
  }

  async function readLatestSnapshot(): Promise<WorkingTreeSnapshot> {
    return latestWorkingTreeSnapshot ?? readFreshSnapshot();
  }

  // After staging, only those files changed in Git, so only they are read again; the rest of the latest snapshot is
  // kept. Many files at once (Stage all) get a full read, which is about as quick and keeps command lines short.
  async function readSnapshotAfterChangingFiles(changedPaths: readonly string[]): Promise<WorkingTreeSnapshot> {
    const pathCharacterCount = changedPaths.reduce((characterCount, filePath) => characterCount + filePath.length + 1, 0);
    if (!latestWorkingTreeSnapshot || changedPaths.length > PATHS_PER_GIT_CALL || pathCharacterCount > MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL) {
      return readFreshSnapshot();
    }
    const { repository, workingTreeChanges } = latestWorkingTreeSnapshot;
    const rereadChanges = await readWorkingTreeChanges(repository, changedPaths);
    // A switch, or a full read that finished meanwhile, could be older than the staging: read everything again.
    if (latestWorkingTreeSnapshot?.workingTreeChanges !== workingTreeChanges) return readFreshSnapshot();
    const changedPathSet = new Set(changedPaths);
    const keptChanges = workingTreeChanges.filter(
      (change) => !changedPathSet.has(change.path) && (change.previousPath === null || !changedPathSet.has(change.previousPath)),
    );
    const mergedChanges = [...keptChanges, ...rereadChanges].sort((firstChange, secondChange) => (firstChange.path < secondChange.path ? -1 : 1));
    latestWorkingTreeSnapshot = { repository, workingTreeChanges: mergedChanges };
    return latestWorkingTreeSnapshot;
  }

  // Opens the new repository first, so a folder that is not a repository leaves the current one in place.
  async function switchRepository(requestedPath: string) {
    const repository = await openRepository(requestedPath);
    repositoryPath = repository.repositoryRootPath;
    latestWorkingTreeSnapshot = undefined;
    return repositoryPath;
  }

  return {
    readFreshSnapshot,
    readLatestSnapshot,
    readSnapshotAfterChangingFiles,
    switchRepository,
    readRepositoryPath: () => repositoryPath,
  };
}

export type WorkingTreeSnapshotStore = ReturnType<typeof createWorkingTreeSnapshotStore>;
