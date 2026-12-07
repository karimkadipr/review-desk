import { MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL, PATHS_PER_GIT_CALL } from "./constants";
import type { OpenedRepository, TrackedChange } from "./types";

type DiffableTrackedChange = Pick<TrackedChange, "path" | "previousPath">;

// One git call per batch of paths; a file whose patch can't be matched back by its header gets its own call.
export async function readTrackedFileDiffs(
  repository: OpenedRepository,
  trackedChanges: DiffableTrackedChange[],
): Promise<Map<string, string>> {
  const trackedChangeBatches = splitIntoGitCallBatches(trackedChanges);
  const batchDiffTexts = await Promise.all(
    trackedChangeBatches.map((trackedChangeBatch) => readTrackedFileDiffBatch(repository, trackedChangeBatch)),
  );
  const diffTextsByPath = new Map(batchDiffTexts.flatMap((batchDiffTextsByPath) => [...batchDiffTextsByPath]));

  const unmatchedTrackedChanges = trackedChanges.filter((trackedChange) => !diffTextsByPath.has(trackedChange.path));
  const fallbackDiffTexts = await Promise.all(
    unmatchedTrackedChanges.map(
      async (trackedChange) =>
        [trackedChange.path, await runPatchCommand(repository, toPathspecs(trackedChange))] as const,
    ),
  );
  fallbackDiffTexts.forEach(([filePath, diffText]) => diffTextsByPath.set(filePath, diffText));

  return diffTextsByPath;
}

async function readTrackedFileDiffBatch(repository: OpenedRepository, trackedChangeBatch: DiffableTrackedChange[]) {
  const patchText = await runPatchCommand(repository, trackedChangeBatch.flatMap(toPathspecs));
  const pathsByExpectedHeaderLine = new Map(
    trackedChangeBatch.map((trackedChange) => [
      `diff --git a/${trackedChange.previousPath ?? trackedChange.path} b/${trackedChange.path}`,
      trackedChange.path,
    ]),
  );

  const diffTextsByPath = new Map<string, string>();
  patchText.split(/^(?=diff --git )/m).forEach((filePatchText) => {
    const headerLine = filePatchText.slice(0, filePatchText.indexOf("\n"));
    const filePath = pathsByExpectedHeaderLine.get(headerLine);
    if (filePath === undefined) return;
    // A type change (e.g. symlink to file) arrives as two patches with the same header.
    diffTextsByPath.set(filePath, (diffTextsByPath.get(filePath) ?? "") + filePatchText);
  });
  return diffTextsByPath;
}

function runPatchCommand(repository: OpenedRepository, pathspecs: string[]) {
  return repository.git.raw([
    "--literal-pathspecs",
    "diff",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    // Full blob ids make the diff text, and so its hash, change whenever a binary file changes.
    "--full-index",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "-M",
    repository.baseRevision,
    "--",
    ...pathspecs,
  ]);
}

function toPathspecs(trackedChange: DiffableTrackedChange) {
  return trackedChange.previousPath ? [trackedChange.previousPath, trackedChange.path] : [trackedChange.path];
}

// Bounded by path count and by pathspec characters, so a batch of long paths still fits on one command line.
export function splitIntoGitCallBatches<BatchedChange extends DiffableTrackedChange>(
  trackedChanges: readonly BatchedChange[],
  {
    maximumPathsPerCall = PATHS_PER_GIT_CALL,
    maximumPathspecCharactersPerCall = MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL,
  } = {},
): BatchedChange[][] {
  const batches: BatchedChange[][] = [];
  let currentBatch: BatchedChange[] = [];
  let currentBatchCharacterCount = 0;
  trackedChanges.forEach((trackedChange) => {
    // +1 for the space that separates arguments on the command line.
    const pathspecCharacterCount = toPathspecs(trackedChange).reduce(
      (characterCount, pathspec) => characterCount + pathspec.length + 1,
      0,
    );
    const isCurrentBatchFull =
      currentBatch.length >= maximumPathsPerCall ||
      currentBatchCharacterCount + pathspecCharacterCount > maximumPathspecCharactersPerCall;
    if (currentBatch.length > 0 && isCurrentBatchFull) {
      batches.push(currentBatch);
      currentBatch = [];
      currentBatchCharacterCount = 0;
    }
    currentBatch.push(trackedChange);
    currentBatchCharacterCount += pathspecCharacterCount;
  });
  if (currentBatch.length > 0) batches.push(currentBatch);
  return batches;
}
