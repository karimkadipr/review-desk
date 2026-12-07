import path from "node:path";
import { truncateDiffText } from "../../batching/truncateDiffText";
import type { WorkingTreeChange } from "../../git/types";
import type { ReviewTier } from "../../reviewTierRules/types";
import { LOCKFILE_FILE_NAMES } from "../learn/constants";
import {
  DECISION_LOG_RELATIVE_PATH,
  MAXIMUM_DECISION_DIFF_CHARACTERS_PER_FILE,
  MAXIMUM_TOTAL_DECISION_DIFF_CHARACTERS,
} from "./constants";

export type DecisionDiffFile = WorkingTreeChange & {
  diffText: string;
  isDiffTruncated: boolean;
};

// Same exclusions as Learn (non-text, secrets, lockfiles, always_low), and never the decision log itself.
// Diffs are taken in path order until the total budget is spent; the rest are listed by name only.
export function selectDecisionDiffFiles(
  workingTreeChanges: readonly WorkingTreeChange[],
  findReviewTier: (workingTreeChange: WorkingTreeChange) => ReviewTier | null,
) {
  const diffFiles: DecisionDiffFile[] = [];
  const listedOnlyFiles: WorkingTreeChange[] = [];
  let totalDiffCharacterCount = 0;

  workingTreeChanges.forEach((workingTreeChange) => {
    const { diffText } = workingTreeChange;
    const isSendable =
      workingTreeChange.diffKind === "text" &&
      diffText !== null &&
      diffText !== "" &&
      workingTreeChange.path !== DECISION_LOG_RELATIVE_PATH &&
      !LOCKFILE_FILE_NAMES.has(path.posix.basename(workingTreeChange.path)) &&
      findReviewTier(workingTreeChange) !== "always-low";
    if (!isSendable) return;

    const truncatedDiff = truncateDiffText(
      diffText,
      MAXIMUM_DECISION_DIFF_CHARACTERS_PER_FILE,
    );
    if (
      totalDiffCharacterCount + truncatedDiff.diffText.length >
      MAXIMUM_TOTAL_DECISION_DIFF_CHARACTERS
    ) {
      listedOnlyFiles.push(workingTreeChange);
      return;
    }
    diffFiles.push({
      ...workingTreeChange,
      diffText: truncatedDiff.diffText,
      isDiffTruncated: truncatedDiff.isDiffTruncated,
    });
    totalDiffCharacterCount += truncatedDiff.diffText.length;
  });

  return { diffFiles, listedOnlyFiles };
}
