import type { TriagedFile } from "./triage";

// Highest score first; unscored files last; ties by path so the order is stable between runs.
export function sortTriagedFiles(triagedFiles: readonly TriagedFile[]) {
  return [...triagedFiles].sort((firstFile, secondFile) => {
    const scoreDifference = (secondFile.score ?? 0) - (firstFile.score ?? 0);
    if (scoreDifference !== 0) return scoreDifference;
    return firstFile.path < secondFile.path ? -1 : firstFile.path > secondFile.path ? 1 : 0;
  });
}
