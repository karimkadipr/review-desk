import { stat } from "node:fs/promises";
import path from "node:path";
import { simpleGit, type SimpleGit } from "simple-git";
import { EMPTY_TREE_HASH } from "./constants";
import { NotAGitRepositoryError } from "./NotAGitRepositoryError";
import type { OpenedRepository } from "./types";

export const DETACHED_HEAD_BRANCH_NAME = "(detached HEAD)";

// Asked each time it matters: the branch can be switched outside Reviewdesk while the repository stays open.
export async function readCurrentBranchName(git: SimpleGit) {
  const currentBranchOutput = await git.raw(["branch", "--show-current"]).catch(() => "");
  return currentBranchOutput.trim() || DETACHED_HEAD_BRANCH_NAME;
}

export async function openRepository(requestedPath: string): Promise<OpenedRepository> {
  // simple-git throws its own error on a missing folder, before the repository check can explain it.
  const isFolder = await stat(requestedPath).then(
    (folderStats) => folderStats.isDirectory(),
    () => false,
  );
  if (!isFolder) throw new NotAGitRepositoryError(requestedPath, "is not an existing folder");

  const isRepository = await simpleGit({ baseDir: requestedPath })
    .checkIsRepo()
    .catch(() => false);
  if (!isRepository) throw new NotAGitRepositoryError(requestedPath);

  const topLevelOutput = await simpleGit({ baseDir: requestedPath }).revparse(["--show-toplevel"]);
  const repositoryRootPath = path.resolve(topLevelOutput.trim());
  const git = simpleGit({ baseDir: repositoryRootPath, config: ["core.quotePath=false"] });

  const [hasCommits, branchName] = await Promise.all([
    git.raw(["rev-parse", "--verify", "HEAD"]).then(
      () => true,
      () => false,
    ),
    readCurrentBranchName(git),
  ]);

  return {
    git,
    repositoryRootPath,
    repositoryName: path.basename(repositoryRootPath),
    branchName,
    hasCommits,
    baseRevision: hasCommits ? "HEAD" : EMPTY_TREE_HASH,
  };
}
