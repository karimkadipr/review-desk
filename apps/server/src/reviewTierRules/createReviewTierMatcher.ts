import picomatch from "picomatch";
import type { ReviewTier, ReviewTierRules } from "./types";

type FileLocation = {
  path: string;
  previousPath: string | null;
};

function compilePatterns(patterns: string[]): (filePath: string) => boolean {
  return patterns.length === 0 ? () => false : picomatch(patterns, { dot: true });
}

// Errs toward reading: always-high wins over always-low, a rename is high if either path is,
// and low only if both are (moving code out of src/generated/ must not skip the AI).
export function createReviewTierMatcher(reviewTierRules: ReviewTierRules) {
  const isAlwaysHighPath = compilePatterns(reviewTierRules.alwaysHighPatterns);
  const isAlwaysLowPath = compilePatterns(reviewTierRules.alwaysLowPatterns);

  return function findReviewTier({ path, previousPath }: FileLocation): ReviewTier | null {
    const filePaths = previousPath === null ? [path] : [path, previousPath];
    if (filePaths.some((filePath) => isAlwaysHighPath(filePath))) {
      return "always-high";
    }
    if (filePaths.every((filePath) => isAlwaysLowPath(filePath))) {
      return "always-low";
    }
    return null;
  };
}
