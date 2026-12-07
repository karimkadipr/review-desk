import { describe, expect, it } from "vitest";
import {
  isKnownLearnTopic,
  type ChangedFile,
  type LearnItem,
  type LearnItemKind,
} from "@reviewdesk/shared";
import { applyLearnRunEvent } from "./applyLearnRunEvent";
import { countFilesChangedSinceRun } from "./countFilesChangedSinceRun";
import { groupLearnItemsByKind } from "./groupLearnItemsByKind";
import type { LearnRunState } from "./types";

function createLearnItem(
  title: string,
  kind: LearnItemKind = "pattern",
): LearnItem {
  return {
    id: `id-${title}`,
    title,
    kind,
    isNewDependency: false,
    whyItMatters: "",
    explanationMd: "",
    exampleFromDiff: { path: "src/a.ts", snippet: "a();" },
    pitfalls: [],
    learnMoreQuery: title,
    isSnippetInDiff: true,
  };
}

function createChangedFile(path: string, diffHash: string | null): ChangedFile {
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

const rerunningState: LearnRunState = {
  status: "running",
  learnItems: [createLearnItem("From the last run")],
  completedBatchCount: 0,
  batchCount: undefined,
  isMerging: false,
  completedLearnRun: undefined,
  errorMessage: undefined,
};

describe("applyLearnRunEvent", () => {
  it("keeps the last briefing until the first batch arrives, then adds batch items without repeats", () => {
    const startedState = applyLearnRunEvent(rerunningState, {
      type: "started",
      batchCount: 2,
    });
    expect(startedState.learnItems.map((learnItem) => learnItem.title)).toEqual(
      ["From the last run"],
    );

    const firstBatchState = applyLearnRunEvent(startedState, {
      type: "batch-completed",
      completedBatchCount: 1,
      batchCount: 2,
      learnItems: [createLearnItem("Zod"), createLearnItem("Partial indexes")],
    });
    const secondBatchState = applyLearnRunEvent(firstBatchState, {
      type: "batch-completed",
      completedBatchCount: 2,
      batchCount: 2,
      learnItems: [
        createLearnItem("Zod"),
        createLearnItem("Server-sent events"),
      ],
    });
    expect(
      secondBatchState.learnItems.map((learnItem) => learnItem.title),
    ).toEqual(["Zod", "Partial indexes", "Server-sent events"]);

    const mergingState = applyLearnRunEvent(secondBatchState, {
      type: "merging",
    });
    expect(mergingState.isMerging).toBe(true);
    const learnRun = {
      learnItems: [createLearnItem("Zod")],
      batchCount: 2,
      failedBatchCount: 0,
      cachedCallCount: 0,
      sentFileCount: 3,
      mergeFailureMessage: null,
      diffHashByPath: {},
      costUsd: 0.1,
      durationMilliseconds: 10,
    };
    expect(
      applyLearnRunEvent(mergingState, { type: "completed", learnRun }),
    ).toMatchObject({
      status: "completed",
      isMerging: false,
      learnItems: learnRun.learnItems,
      completedLearnRun: learnRun,
    });
  });
});

describe("groupLearnItemsByKind", () => {
  it("orders groups by their most important item", () => {
    const learnItemGroups = groupLearnItemsByKind([
      createLearnItem("Partial indexes", "database"),
      createLearnItem("Zod", "library"),
      createLearnItem("Row locks", "database"),
    ]);
    expect(
      learnItemGroups.map((learnItemGroup) => [
        learnItemGroup.kind,
        learnItemGroup.learnItems.length,
      ]),
    ).toEqual([
      ["database", 2],
      ["library", 1],
    ]);
  });
});

describe("isKnownLearnTopic", () => {
  it("matches a known topic by id, or by title whatever its case and punctuation", () => {
    const knownLearnTopics = [
      {
        id: "other-id",
        title: "Postgres: partial indexes",
        kind: "database" as const,
      },
    ];
    expect(
      isKnownLearnTopic(
        { id: "new-id", title: "postgres partial-indexes" },
        knownLearnTopics,
      ),
    ).toBe(true);
    expect(
      isKnownLearnTopic({ id: "other-id", title: "Renamed" }, knownLearnTopics),
    ).toBe(true);
    expect(
      isKnownLearnTopic(
        { id: "new-id", title: "Postgres row locks" },
        knownLearnTopics,
      ),
    ).toBe(false);
  });
});

describe("countFilesChangedSinceRun", () => {
  it("counts edited, added and removed files", () => {
    const diffHashByPathAtRun = {
      "same.ts": "h1",
      "edited.ts": "h2",
      "removed.ts": "h3",
      "secret.env": null,
    };
    const changedFiles = [
      createChangedFile("same.ts", "h1"),
      createChangedFile("edited.ts", "h2-new"),
      createChangedFile("added.ts", "h4"),
      createChangedFile("secret.env", null),
    ];
    expect(countFilesChangedSinceRun(diffHashByPathAtRun, changedFiles)).toBe(
      3,
    );
    expect(
      countFilesChangedSinceRun(diffHashByPathAtRun, changedFiles.slice(0, 1)),
    ).toBe(3);
  });
});
