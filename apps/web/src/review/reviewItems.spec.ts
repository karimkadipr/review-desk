import { describe, expect, it } from "vitest";
import { applyItemReviewUpdate, EMPTY_REVIEW_STATE } from "@reviewdesk/shared";
import { buildReviewItemKey, fingerprintReviewItem, type ReviewItem } from "./reviewItems";

const decisionItem: ReviewItem = { kind: "decision", identity: "Use a partial index", filePaths: ["src/b.ts", "src/a.ts", "src/a.ts"] };

describe("review items", () => {
  it("keys an item by branch, kind and title, ignoring case and surrounding spaces", () => {
    expect(buildReviewItemKey("feature", { ...decisionItem, identity: "  use a PARTIAL index " })).toBe(
      buildReviewItemKey("feature", decisionItem),
    );
    expect(buildReviewItemKey("other-branch", decisionItem)).not.toBe(buildReviewItemKey("feature", decisionItem));
    expect(buildReviewItemKey("feature", { ...decisionItem, kind: "flow" })).not.toBe(buildReviewItemKey("feature", decisionItem));
  });

  it("keeps the fingerprint while the item's files are unchanged, whatever their order, and changes it with a diff", () => {
    const diffHashByPath = new Map([
      ["src/a.ts", "hash-a"],
      ["src/b.ts", "hash-b"],
      ["src/unrelated.ts", "hash-u"],
    ]);
    const fingerprint = fingerprintReviewItem(decisionItem, diffHashByPath);

    expect(fingerprintReviewItem({ ...decisionItem, filePaths: ["src/a.ts", "src/b.ts"] }, diffHashByPath)).toBe(fingerprint);
    expect(fingerprintReviewItem(decisionItem, new Map([...diffHashByPath, ["src/unrelated.ts", "hash-u2"]]))).toBe(fingerprint);
    expect(fingerprintReviewItem(decisionItem, new Map([...diffHashByPath, ["src/b.ts", "hash-b2"]]))).not.toBe(fingerprint);
  });

  it("marks and unmarks one item without touching the others", () => {
    const reviewState = { ...EMPTY_REVIEW_STATE, reviewedItemFingerprintByKey: { kept: "f0" } };
    const markedReviewState = applyItemReviewUpdate(reviewState, { itemKey: "__proto__", fingerprint: "f1", isReviewed: true });
    expect(markedReviewState.reviewedItemFingerprintByKey).toEqual({ kept: "f0", ["__proto__"]: "f1" });
    expect(Object.keys(markedReviewState.reviewedItemFingerprintByKey)).toEqual(["kept", "__proto__"]);

    const unmarkedReviewState = applyItemReviewUpdate(markedReviewState, { itemKey: "__proto__", fingerprint: "", isReviewed: false });
    expect(Object.keys(unmarkedReviewState.reviewedItemFingerprintByKey)).toEqual(["kept"]);
  });
});
