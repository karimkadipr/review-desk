import { describe, expect, it } from "vitest";
import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { applyTriageRunEvent } from "./applyTriageRunEvent";
import { findScoreTier } from "./findScoreTier";
import { matchTriageToChangedFiles } from "./matchTriageToChangedFiles";
import { sortChangedFilesByTriage } from "./sortChangedFilesByTriage";
import type { TriageRunState } from "./types";

function createTriagedFile(
  path: string,
  score: number | null,
  diffHash = `hash-${path}`,
): TriagedFile {
  return {
    path,
    score,
    diffHash,
    category: "other",
    reason: `reason for ${path}`,
    summary: "",
    watchFor: [],
    confidence: "high",
    scoreSource: "ai",
    isRaisedToRuleFloor: false,
  };
}

function createChangedFile(
  path: string,
  diffHash = `hash-${path}`,
): ChangedFile {
  return {
    path,
    previousPath: null,
    changeKind: "modified",
    diffKind: "text",
    additions: 1,
    deletions: 0,
    diffHash,
    stagingState: "unstaged",
  };
}

const runningState: TriageRunState = {
  status: "running",
  triagedFiles: [createTriagedFile("a.ts", 9), createTriagedFile("b.ts", 2)],
  completedBatchCount: 0,
  batchCount: undefined,
  completedTriageRun: undefined,
  errorMessage: undefined,
};

describe("findScoreTier", () => {
  it("maps scores to the plan's tiers", () => {
    expect([10, 8, 7, 5, 4, 1, null].map(findScoreTier)).toEqual([
      "must-read",
      "must-read",
      "skim",
      "skim",
      "skip",
      "skip",
      "unscored",
    ]);
  });
});

describe("applyTriageRunEvent", () => {
  it("keeps previous scores during a re-run and replaces them file by file", () => {
    const startedState = applyTriageRunEvent(runningState, {
      type: "started",
      batchCount: 1,
      triagedFiles: [createTriagedFile("lock.yaml", 1)],
    });
    expect(
      startedState.triagedFiles.map((triagedFile) => triagedFile.path),
    ).toEqual(["a.ts", "b.ts", "lock.yaml"]);

    const batchState = applyTriageRunEvent(startedState, {
      type: "batch-completed",
      completedBatchCount: 1,
      batchCount: 1,
      triagedFiles: [createTriagedFile("b.ts", 10)],
    });
    expect(
      batchState.triagedFiles.map((triagedFile) => [
        triagedFile.path,
        triagedFile.score,
      ]),
    ).toEqual([
      ["b.ts", 10],
      ["a.ts", 9],
      ["lock.yaml", 1],
    ]);
    expect(batchState).toMatchObject({
      status: "running",
      completedBatchCount: 1,
      batchCount: 1,
    });
  });

  it("ends with the server's final list, or with the failure message", () => {
    const triageRun = {
      triagedFiles: [createTriagedFile("a.ts", 9)],
      batchCount: 0,
      failedBatchCount: 0,
      cachedFileCount: 1,
      costUsd: 0,
      durationMilliseconds: 3,
    };
    expect(
      applyTriageRunEvent(runningState, { type: "completed", triageRun }),
    ).toMatchObject({
      status: "completed",
      triagedFiles: triageRun.triagedFiles,
      completedTriageRun: triageRun,
    });
    expect(
      applyTriageRunEvent(runningState, {
        type: "failed",
        message: "Not logged in",
      }),
    ).toMatchObject({
      status: "failed",
      errorMessage: "Not logged in",
      triagedFiles: runningState.triagedFiles,
    });
  });
});

describe("matchTriageToChangedFiles and sortChangedFilesByTriage", () => {
  const triagedFiles = [
    createTriagedFile("auth.ts", 9),
    createTriagedFile("edited.ts", 6),
    createTriagedFile("logo.png", null),
  ];
  const changedFiles = [
    createChangedFile("auth.ts"),
    createChangedFile("edited.ts", "hash-after-refresh"),
    createChangedFile("logo.png"),
    createChangedFile("new.ts"),
    createChangedFile("style.css"),
  ];

  it("drops results whose diff changed or whose file is gone, and lists the untriaged files", () => {
    const { currentTriagedFiles, untriagedChangedFiles } =
      matchTriageToChangedFiles(changedFiles, [
        ...triagedFiles,
        createTriagedFile("deleted-since.ts", 8),
        createTriagedFile("style.css", 1),
      ]);
    expect(currentTriagedFiles.map((triagedFile) => triagedFile.path)).toEqual([
      "auth.ts",
      "logo.png",
      "style.css",
    ]);
    expect(
      untriagedChangedFiles.map((changedFile) => changedFile.path),
    ).toEqual(["edited.ts", "new.ts"]);
  });

  it("puts untriaged files first, then highest score, unscored last", () => {
    const { triagedFileByPath } = matchTriageToChangedFiles(changedFiles, [
      ...triagedFiles,
      createTriagedFile("style.css", 1),
    ]);
    expect(
      sortChangedFilesByTriage(changedFiles, triagedFileByPath).map(
        (changedFile) => changedFile.path,
      ),
    ).toEqual(["edited.ts", "new.ts", "auth.ts", "style.css", "logo.png"]);
  });
});
