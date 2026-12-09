import { describe, expect, it } from "vitest";
import type { ChangedFile, ReviewBatchesRunResponse, StagingState } from "@reviewdesk/shared";
import { buildBatchesView } from "./buildBatchesView";
import { findNextReviewStop } from "./findNextReviewStop";

function changedFile(path: string, stagingState: StagingState): ChangedFile {
  return { path, previousPath: null, changeKind: "modified", diffKind: "text", additions: 1, deletions: 0, diffHash: `hash-${path}`, stagingState };
}

function batch(id: string, paths: string[]) {
  return { id, title: id, summary: "", requests: [], files: paths.map((path) => ({ path, role: "" })) };
}

const reviewBatchesRun: ReviewBatchesRunResponse = {
  sections: [
    { id: "s1", title: "Team section", batches: [batch("create", ["router.ts", "create.ts", "form.tsx"]), batch("delete", ["router.ts", "delete.ts"])] },
    { id: "s2", title: "Settings", batches: [batch("rename", ["settings.ts"])] },
  ],
  unbatchedFilePaths: ["left-out.ts"],
  diffHashByPath: {},
  isFromCache: true,
  generatedAt: "2026-12-09T10:00:00Z",
  costUsd: 0,
  durationMilliseconds: 0,
};

function viewWith(stagedPaths: string[] = []) {
  const paths = ["router.ts", "create.ts", "form.tsx", "delete.ts", "settings.ts", "left-out.ts"];
  return buildBatchesView({
    reviewBatchesRun,
    triagedFileByPath: new Map(),
    changedFiles: paths.map((path) => changedFile(path, stagedPaths.includes(path) ? "staged" : "unstaged")),
  });
}

describe("findNextReviewStop", () => {
  it("goes to the next file of the batch, wrapping round to one skipped before", () => {
    const batchesView = viewWith();
    expect(findNextReviewStop({ batchesView, fromBatchId: "create", fromFilePath: "router.ts", justStagedPaths: new Set(["router.ts"]) })).toEqual({
      batchId: "create",
      filePath: "create.ts",
    });
    expect(
      findNextReviewStop({ batchesView, fromBatchId: "create", fromFilePath: "form.tsx", justStagedPaths: new Set(["form.tsx", "create.ts"]) }),
    ).toEqual({ batchId: "create", filePath: "router.ts" });
  });

  it("moves to the first file still to review in the next batch once a batch is done", () => {
    // router.ts is in both batches: staged in "create", it no longer needs reading in "delete".
    const batchesView = viewWith(["create.ts", "form.tsx"]);
    expect(findNextReviewStop({ batchesView, fromBatchId: "create", fromFilePath: "router.ts", justStagedPaths: new Set(["router.ts"]) })).toEqual({
      batchId: "delete",
      filePath: "delete.ts",
    });
    // "Stage batch" on the last batch wraps round to an earlier one not done.
    expect(findNextReviewStop({ batchesView, fromBatchId: "rename", fromFilePath: undefined, justStagedPaths: new Set(["settings.ts"]) })).toEqual({
      batchId: "create",
      filePath: "router.ts",
    });
  });

  it("ends with the files in no batch, and stops once everything is staged", () => {
    const batchesView = viewWith(["router.ts", "create.ts", "form.tsx", "delete.ts"]);
    expect(findNextReviewStop({ batchesView, fromBatchId: "rename", fromFilePath: "settings.ts", justStagedPaths: new Set(["settings.ts"]) })).toEqual({
      batchId: undefined,
      filePath: "left-out.ts",
    });
    expect(findNextReviewStop({ batchesView, fromBatchId: undefined, fromFilePath: "left-out.ts", justStagedPaths: new Set(["left-out.ts", "settings.ts"]) })).toBeUndefined();
  });
});
