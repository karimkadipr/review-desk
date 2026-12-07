import { MAXIMUM_DIFF_CHARACTERS_PER_FILE } from "./constants";

export function truncateDiffText(diffText: string, maximumCharacters = MAXIMUM_DIFF_CHARACTERS_PER_FILE) {
  if (diffText.length <= maximumCharacters) {
    return { diffText, isDiffTruncated: false, originalDiffCharacterCount: diffText.length };
  }
  const lastLineBreakBeforeLimit = diffText.lastIndexOf("\n", maximumCharacters);
  const cutIndex = lastLineBreakBeforeLimit > 0 ? lastLineBreakBeforeLimit + 1 : maximumCharacters;
  return {
    diffText: diffText.slice(0, cutIndex),
    isDiffTruncated: true,
    originalDiffCharacterCount: diffText.length,
  };
}
