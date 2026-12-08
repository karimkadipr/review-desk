import type { BranchComparison } from "@reviewdesk/shared";

// For prompts: what the change being explained is, in one phrase.
export function describeBranchComparison(branchComparison: BranchComparison) {
  if (branchComparison.mergeBaseCommit === null || branchComparison.baseRef === null) {
    return `set of uncommitted changes on branch ${branchComparison.currentBranchName}`;
  }
  return `branch ${branchComparison.currentBranchName} compared with ${branchComparison.baseRef} (${branchComparison.commits.length} commits)`;
}
