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
    switchRepository,
    readRepositoryPath: () => repositoryPath,
  };
}

export type WorkingTreeSnapshotStore = ReturnType<typeof createWorkingTreeSnapshotStore>;
