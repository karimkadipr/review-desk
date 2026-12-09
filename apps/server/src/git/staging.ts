import type { StagingState } from "@reviewdesk/shared";
import { MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL, PATHS_PER_GIT_CALL } from "./constants";
import type { OpenedRepository } from "./types";
import { withOnlyPaths } from "./withOnlyPaths";

export type StagingPaths = {
  stagedPaths: ReadonlySet<string>;
  unstagedPaths: ReadonlySet<string>;
};

function splitNulSeparatedPaths(gitOutput: string) {
  return new Set(gitOutput.split("\0").filter((filePath) => filePath !== ""));
}

// --no-renames lists both sides of a rename, so a staged rename is found by its old or its new path.
export async function readStagingPaths(repository: OpenedRepository, onlyPaths?: readonly string[]): Promise<StagingPaths> {
  const [stagedOutput, unstagedOutput] = await Promise.all([
    repository.git.raw(withOnlyPaths(["diff", "--cached", "--name-only", "--no-renames", "-z", repository.baseRevision], onlyPaths)),
    repository.git.raw(withOnlyPaths(["diff", "--name-only", "--no-renames", "-z"], onlyPaths)),
  ]);
  return { stagedPaths: splitNulSeparatedPaths(stagedOutput), unstagedPaths: splitNulSeparatedPaths(unstagedOutput) };
}

type StagingStateInput = { path: string; previousPath: string | null; isUntracked: boolean };

export function findStagingState(
  { path: filePath, previousPath, isUntracked }: StagingStateInput,
  { stagedPaths, unstagedPaths }: StagingPaths,
): StagingState {
  if (isUntracked) return "unstaged";
  const isStaged = stagedPaths.has(filePath) || (previousPath !== null && stagedPaths.has(previousPath));
  const hasUnstagedChanges = unstagedPaths.has(filePath);
  if (isStaged && hasUnstagedChanges) return "partially-staged";
  return isStaged ? "staged" : "unstaged";
}

// Windows caps a command line near 32,000 characters, so long path lists go to Git in several calls.
function splitPathsIntoGitCalls(filePaths: readonly string[]) {
  const pathBatches: string[][] = [];
  let currentBatch: string[] = [];
  let currentBatchCharacterCount = 0;
  filePaths.forEach((filePath) => {
    const isCurrentBatchFull =
      currentBatch.length >= PATHS_PER_GIT_CALL ||
      currentBatchCharacterCount + filePath.length + 1 > MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL;
    if (currentBatch.length > 0 && isCurrentBatchFull) {
      pathBatches.push(currentBatch);
      currentBatch = [];
      currentBatchCharacterCount = 0;
    }
    currentBatch.push(filePath);
    currentBatchCharacterCount += filePath.length + 1;
  });
  if (currentBatch.length > 0) pathBatches.push(currentBatch);
  return pathBatches;
}

// One call at a time: parallel Git commands would fight over the index lock.
async function runGitForPathBatches(filePaths: readonly string[], runGitCall: (pathBatch: string[]) => Promise<unknown>) {
  for (const pathBatch of splitPathsIntoGitCalls(filePaths)) await runGitCall(pathBatch);
}

// "add -A" also stages deletions; ":(literal)" keeps a path with "*" or "[" from being read as a pattern.
export async function stageFiles(repository: OpenedRepository, filePaths: readonly string[]) {
  await runGitForPathBatches(filePaths, (pathBatch) =>
    repository.git.raw(["add", "-A", "--", ...pathBatch.map((filePath) => `:(literal)${filePath}`)]),
  );
}

// Before the first commit there is no HEAD to reset to, so unstaging removes the paths from the index instead.
export async function unstageFiles(repository: OpenedRepository, filePaths: readonly string[]) {
  await runGitForPathBatches(filePaths, (pathBatch) => {
    const literalPaths = pathBatch.map((filePath) => `:(literal)${filePath}`);
    return repository.hasCommits
      ? repository.git.raw(["reset", "-q", "HEAD", "--", ...literalPaths])
      : repository.git.raw(["rm", "--cached", "-r", "-q", "--ignore-unmatch", "--", ...literalPaths]);
  });
}
