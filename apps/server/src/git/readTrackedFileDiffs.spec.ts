import { describe, expect, it } from "vitest";
import { PATHS_PER_GIT_CALL } from "./constants";
import { splitIntoGitCallBatches } from "./readTrackedFileDiffs";

function createTrackedChange(filePath: string, previousPath: string | null = null) {
  return { path: filePath, previousPath };
}

describe("splitIntoGitCallBatches", () => {
  it("returns no batches for no changes", () => {
    expect(splitIntoGitCallBatches([])).toEqual([]);
  });

  it("caps the number of paths per git call", () => {
    const trackedChanges = Array.from({ length: 250 }, (_unused, fileIndex) => createTrackedChange(`f${fileIndex}.ts`));
    const batches = splitIntoGitCallBatches(trackedChanges);
    expect(batches.map((batch) => batch.length)).toEqual([PATHS_PER_GIT_CALL, PATHS_PER_GIT_CALL, 50]);
    expect(batches.flat()).toEqual(trackedChanges);
  });

  it("starts a new git call before long paths would overflow the command line", () => {
    const longFolder = "a".repeat(195);
    const trackedChanges = Array.from({ length: 10 }, (_unused, fileIndex) => createTrackedChange(`${longFolder}/${fileIndex}.ts`));
    // Each pathspec is 200 characters plus a separator, so 4 fit in 1000.
    const batches = splitIntoGitCallBatches(trackedChanges, { maximumPathspecCharactersPerCall: 1000 });
    expect(batches.map((batch) => batch.length)).toEqual([4, 4, 2]);
  });

  it("counts both paths of a rename", () => {
    const trackedChanges = [
      createTrackedChange("b".repeat(300), "a".repeat(300)),
      createTrackedChange("d".repeat(300), "c".repeat(300)),
    ];
    const batches = splitIntoGitCallBatches(trackedChanges, { maximumPathspecCharactersPerCall: 1000 });
    expect(batches.map((batch) => batch.length)).toEqual([1, 1]);
  });

  it("still gives a path longer than the limit its own git call", () => {
    const batches = splitIntoGitCallBatches([createTrackedChange("x".repeat(50)), createTrackedChange("short.ts")], {
      maximumPathspecCharactersPerCall: 10,
    });
    expect(batches.map((batch) => batch.map((trackedChange) => trackedChange.path.length))).toEqual([[50], [8]]);
  });
});
