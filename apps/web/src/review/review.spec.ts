import { describe, expect, it } from "vitest";
import {
  applyFileReviewUpdate,
  EMPTY_REVIEW_STATE,
  type ChangedFile,
} from "@reviewdesk/shared";
import { findReviewedFilePaths } from "./findReviewedFilePaths";

function buildChangedFile(path: string, diffHash: string | null): ChangedFile {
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

describe("reviewed files", () => {
  it("counts a tick only while the diff hash still matches", () => {
    const reviewState = {
      ...EMPTY_REVIEW_STATE,
      reviewedDiffHashByPath: {
        "src/unchanged.ts": "hash-1",
        "src/edited.ts": "old-hash",
        "src/gone.ts": "hash-3",
      },
    };
    const changedFiles = [
      buildChangedFile("src/unchanged.ts", "hash-1"),
      buildChangedFile("src/edited.ts", "new-hash"),
    ];

    expect([...findReviewedFilePaths(changedFiles, reviewState)]).toEqual([
      "src/unchanged.ts",
    ]);
  });

  it("treats a null hash as a hash, and a missing entry as unreviewed", () => {
    const reviewState = {
      ...EMPTY_REVIEW_STATE,
      reviewedDiffHashByPath: { "src/unreadable.ts": null },
    };
    const changedFiles = [
      buildChangedFile("src/unreadable.ts", null),
      buildChangedFile("src/other.ts", null),
    ];

    expect([...findReviewedFilePaths(changedFiles, reviewState)]).toEqual([
      "src/unreadable.ts",
    ]);
  });

  it("adds, replaces and removes one file's tick without touching the others, even for odd paths", () => {
    const reviewState = {
      ...EMPTY_REVIEW_STATE,
      reviewedDiffHashByPath: { "src/kept.ts": "hash-1" },
    };

    const tickedReviewState = applyFileReviewUpdate(reviewState, {
      path: "__proto__",
      diffHash: "hash-2",
      isReviewed: true,
    });
    expect(
      Object.getPrototypeOf(tickedReviewState.reviewedDiffHashByPath),
    ).toBe(Object.prototype);
    expect(Object.keys(tickedReviewState.reviewedDiffHashByPath)).toEqual([
      "src/kept.ts",
      "__proto__",
    ]);

    const untickedReviewState = applyFileReviewUpdate(tickedReviewState, {
      path: "__proto__",
      diffHash: "hash-2",
      isReviewed: false,
    });
    expect(untickedReviewState).toEqual({
      ...EMPTY_REVIEW_STATE,
      reviewedDiffHashByPath: { "src/kept.ts": "hash-1" },
    });
  });
});
