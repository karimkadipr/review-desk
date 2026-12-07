import type { FileTriage, TriagedFile, TriageScoreSource } from "@reviewdesk/shared";
import { ALWAYS_HIGH_SCORE_FLOOR } from "../../reviewTierRules/constants";
import type { ReviewTier } from "../../reviewTierRules/types";

type ApplyReviewTierFloorInput = {
  fileTriage: FileTriage;
  diffHash: string | null;
  reviewTier: ReviewTier | null;
  scoreSource: TriageScoreSource;
};

// Rules beat AI: Claude can raise an always_high file's score but never put it below the floor.
export function applyReviewTierFloor({ fileTriage, diffHash, reviewTier, scoreSource }: ApplyReviewTierFloorInput): TriagedFile {
  const isRaisedToRuleFloor = reviewTier === "always-high" && fileTriage.score < ALWAYS_HIGH_SCORE_FLOOR;
  return {
    ...fileTriage,
    score: isRaisedToRuleFloor ? ALWAYS_HIGH_SCORE_FLOOR : fileTriage.score,
    diffHash,
    scoreSource,
    isRaisedToRuleFloor,
  };
}
