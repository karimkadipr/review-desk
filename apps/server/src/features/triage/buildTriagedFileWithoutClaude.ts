import type { TriagedFile } from "@reviewdesk/shared";
import type { WorkingTreeChange } from "../../git/types";
import { ALWAYS_HIGH_SCORE_FLOOR, ALWAYS_LOW_SCORE } from "../../reviewTierRules/constants";
import type { ReviewTier } from "../../reviewTierRules/types";
import { NOT_SENT_TO_CLAUDE_REASONS, SECRET_FILE_SCORE } from "./constants";

// Returns null when only Claude can score the file. Secrets ignore always_low: a changed key is worth a look.
export function buildTriagedFileWithoutClaude(
  workingTreeChange: WorkingTreeChange,
  reviewTier: ReviewTier | null,
): TriagedFile | null {
  const knownFields = {
    path: workingTreeChange.path,
    diffHash: workingTreeChange.diffHash,
    summary: `${workingTreeChange.changeKind}, +${workingTreeChange.additions} -${workingTreeChange.deletions}`,
    watchFor: [],
    isRaisedToRuleFloor: false,
  };

  if (workingTreeChange.diffKind === "excluded") {
    return {
      ...knownFields,
      score: SECRET_FILE_SCORE,
      category: "security",
      reason: "Secret file changed: check it by hand. Its content is never sent to Claude.",
      confidence: "high",
      scoreSource: "secret-file",
    };
  }
  if (reviewTier === "always-low") {
    return {
      ...knownFields,
      score: ALWAYS_LOW_SCORE,
      category: "other",
      reason: "Matches always_low in .review-tiers.yml.",
      confidence: "high",
      scoreSource: "always-low-rule",
    };
  }
  if (workingTreeChange.diffKind === "text") {
    return null;
  }

  const notSentReason = NOT_SENT_TO_CLAUDE_REASONS[workingTreeChange.diffKind];
  if (reviewTier === "always-high") {
    return {
      ...knownFields,
      score: ALWAYS_HIGH_SCORE_FLOOR,
      category: "other",
      reason: `Matches always_high in .review-tiers.yml. ${notSentReason}`,
      confidence: "high",
      scoreSource: "always-high-rule",
    };
  }
  return {
    ...knownFields,
    score: null,
    category: "other",
    reason: notSentReason,
    confidence: "low",
    scoreSource: "not-scored",
  };
}
