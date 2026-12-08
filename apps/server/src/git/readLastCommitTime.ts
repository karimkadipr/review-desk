import type { OpenedRepository } from "./types";

// Work from before the last commit is already committed, so only what came after it explains the uncommitted change.
export async function readLastCommitTime(repository: OpenedRepository) {
  if (!repository.hasCommits) return null;
  const commitTimeText = (await repository.git.raw(["log", "-1", "--format=%cI"])).trim();
  const commitTime = new Date(commitTimeText);
  return Number.isNaN(commitTime.getTime()) ? null : commitTime;
}
