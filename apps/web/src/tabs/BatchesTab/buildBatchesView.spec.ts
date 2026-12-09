import { describe, expect, it } from "vitest";
import type { ChangedFile, ReviewBatchesRunResponse, StagingState, TriagedFile } from "@reviewdesk/shared";
import { buildBatchesView } from "./buildBatchesView";

function changedFile(path: string, stagingState: StagingState, diffHash = `hash-${path}`): ChangedFile {
  return { path, previousPath: null, changeKind: "modified", diffKind: "text", additions: 1, deletions: 0, diffHash, stagingState };
}

function batch(id: string, title: string, paths: string[]) {
  return { id, title, summary: "", requests: [], files: paths.map((path) => ({ path, role: `role of ${path}` })) };
}

const reviewBatchesRun: ReviewBatchesRunResponse = {
  sections: [
    { id: "s1", title: "Settings", batches: [batch("s1-b1", "Rename the app", ["settings.ts"])] },
    {
      id: "s2",
      title: "Team section",
      batches: [batch("s2-b1", "Create a team role", ["router.ts", "create.ts", "copy.json"]), batch("s2-b2", "Delete a team role", ["router.ts", "delete.ts"])],
    },
  ],
  unbatchedFilePaths: ["left-out.ts"],
  diffHashByPath: Object.fromEntries(
    ["settings.ts", "router.ts", "create.ts", "copy.json", "delete.ts", "left-out.ts"].map((path) => [path, `hash-${path}`]),
  ),
  isFromCache: true,
  generatedAt: "2026-12-09T10:00:00Z",
  costUsd: 0,
  durationMilliseconds: 0,
};

const scoreByPath: Record<string, number> = { "settings.ts": 5, "router.ts": 8, "create.ts": 6, "copy.json": 2, "delete.ts": 7 };
const triagedFileByPath = new Map(
  Object.entries(scoreByPath).map(([path, score]) => [path, { path, score } as TriagedFile]),
);

describe("buildBatchesView", () => {
  it("keeps the order it was given, marks must-read work, and shows a file staged in every batch it is in", () => {
    const batchesView = buildBatchesView({
      reviewBatchesRun,
      triagedFileByPath,
      changedFiles: [
        changedFile("settings.ts", "unstaged"),
        changedFile("router.ts", "staged"),
        changedFile("create.ts", "staged"),
        changedFile("copy.json", "staged"),
        changedFile("delete.ts", "unstaged"),
        changedFile("left-out.ts", "unstaged"),
      ],
    });

    // Triage never reorders: "Settings" has no must-read file and still comes first.
    expect(batchesView.sections.map((section) => section.title)).toEqual(["Settings", "Team section"]);
    expect(batchesView.sections[0]?.batches[0]?.isMustRead).toBe(false);
    const [createBatch, deleteBatch] = batchesView.sections[1]?.batches ?? [];
    expect(createBatch).toMatchObject({ isMustRead: true, status: "done", stagedFileCount: 3, unstagedFilePaths: [] });
    // The low-scored copy.json keeps its place in the reading order.
    expect(createBatch?.files.map((fileView) => fileView.path)).toEqual(["router.ts", "create.ts", "copy.json"]);
    expect(createBatch?.files[0]?.otherBatchTitles).toEqual(["Delete a team role"]);
    expect(deleteBatch).toMatchObject({ status: "started", unstagedFilePaths: ["delete.ts"] });
    expect(deleteBatch?.files[0]).toMatchObject({ path: "router.ts", stagingState: "staged" });
    expect(batchesView).toMatchObject({ batchCount: 3, doneBatchCount: 1, changedSinceCount: 0 });
    expect(batchesView.unbatchedFiles.map((fileView) => fileView.path)).toEqual(["left-out.ts"]);
  });

  it("marks files changed since, adds new ones to the files in no batch, and ignores files no longer changed", () => {
    const batchesView = buildBatchesView({
      reviewBatchesRun,
      triagedFileByPath,
      changedFiles: [changedFile("router.ts", "unstaged", "edited"), changedFile("brand-new.ts", "unstaged")],
    });

    const createBatch = batchesView.sections[1]?.batches[0];
    expect(createBatch?.files[0]).toMatchObject({ path: "router.ts", isChangedSince: true });
    expect(createBatch?.files[1]).toMatchObject({ path: "create.ts", stagingState: undefined, isChangedSince: false });
    expect(createBatch?.unstagedFilePaths).toEqual(["router.ts"]);
    // Every file of "Rename the app" was committed or reverted: nothing is left to review in it.
    expect(batchesView.sections[0]?.batches[0]?.status).toBe("done");
    expect(batchesView.unbatchedFiles.map((fileView) => fileView.path)).toEqual(["brand-new.ts"]);
    expect(batchesView.changedSinceCount).toBe(2);
  });
});
