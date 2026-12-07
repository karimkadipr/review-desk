import { describe, expect, it } from "vitest";
import type { ChangedFile, StagingState } from "@reviewdesk/shared";
import { groupChangedFilesByStaging } from "./groupChangedFilesByStaging";

function buildChangedFile(
  path: string,
  stagingState: StagingState,
): ChangedFile {
  return {
    path,
    previousPath: null,
    changeKind: "modified",
    diffKind: "text",
    additions: 1,
    deletions: 0,
    diffHash: path,
    stagingState,
  };
}

describe("groupChangedFilesByStaging", () => {
  it("lists a partly staged file in both groups and keeps the order", () => {
    const { stagedFiles, unstagedFiles } = groupChangedFilesByStaging([
      buildChangedFile("a.ts", "unstaged"),
      buildChangedFile("b.ts", "partially-staged"),
      buildChangedFile("c.ts", "staged"),
    ]);
    expect(stagedFiles.map((changedFile) => changedFile.path)).toEqual([
      "b.ts",
      "c.ts",
    ]);
    expect(unstagedFiles.map((changedFile) => changedFile.path)).toEqual([
      "a.ts",
      "b.ts",
    ]);
  });
});
