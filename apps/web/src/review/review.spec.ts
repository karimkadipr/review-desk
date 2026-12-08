import { describe, expect, it } from "vitest";
import { applyFileReviewUpdate, EMPTY_REVIEW_STATE } from "@reviewdesk/shared";

describe("review state", () => {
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
