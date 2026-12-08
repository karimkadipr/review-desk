import type { TriagedFile } from "@reviewdesk/shared";

export type ScoreRange = { lowestScore: number; highestScore: number };

// The files whose score falls in the range, both ends included. Unscored files never match: nobody looked at them.
export function selectPathsByScore(triagedFiles: readonly TriagedFile[], { lowestScore, highestScore }: ScoreRange) {
  return triagedFiles
    .filter((triagedFile) => triagedFile.score !== null && triagedFile.score >= lowestScore && triagedFile.score <= highestScore)
    .map((triagedFile) => triagedFile.path);
}
