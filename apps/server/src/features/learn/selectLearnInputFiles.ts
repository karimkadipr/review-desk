import path from "node:path";
import type { WorkingTreeChange } from "../../git/types";
import type { ReviewTier } from "../../reviewTierRules/types";
import { DEPENDENCY_MANIFEST_FILE_NAMES, DEPENDENCY_MANIFEST_FILE_PATTERN, LOCKFILE_FILE_NAMES } from "./constants";

export type LearnInputFile = WorkingTreeChange & { diffText: string };

function isDependencyManifest(filePath: string) {
  const fileName = path.posix.basename(filePath);
  return DEPENDENCY_MANIFEST_FILE_NAMES.has(fileName) || DEPENDENCY_MANIFEST_FILE_PATTERN.test(fileName);
}

// Only text diffs are sent. Secret files, lockfiles and always_low files (generated code, snapshots) never are.
export function selectLearnInputFiles(
  workingTreeChanges: readonly WorkingTreeChange[],
  findReviewTier: (workingTreeChange: WorkingTreeChange) => ReviewTier | null,
) {
  const manifestFiles: LearnInputFile[] = [];
  const otherFiles: LearnInputFile[] = [];

  workingTreeChanges.forEach((workingTreeChange) => {
    const { diffText } = workingTreeChange;
    if (workingTreeChange.diffKind !== "text" || diffText === null || diffText === "") return;
    if (LOCKFILE_FILE_NAMES.has(path.posix.basename(workingTreeChange.path))) return;

    const learnInputFile = { ...workingTreeChange, diffText };
    if (isDependencyManifest(workingTreeChange.path)) {
      manifestFiles.push(learnInputFile);
    } else if (findReviewTier(workingTreeChange) !== "always-low") {
      otherFiles.push(learnInputFile);
    }
  });

  return { manifestFiles, otherFiles };
}
