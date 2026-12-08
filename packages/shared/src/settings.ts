import { z } from "zod";

// What the reviewer chose for this repository, in its .reviewdesk/settings.json.
export const reviewdeskSettingsSchema = z.object({
  // The branch this work will be merged into. null: Reviewdesk picks staging, then main, then master.
  baseBranch: z.string().trim().min(1).max(200).nullable(),
});

export const branchCommitSchema = z.object({
  hash: z.string(),
  subject: z.string(),
  committedAt: z.string(),
});

// What the big-picture tabs compare: everything since the current branch left the base branch, uncommitted work included.
export const branchComparisonSchema = z.object({
  currentBranchName: z.string(),
  // The branch name compared with; null when none was found and only uncommitted changes are shown.
  baseBranch: z.string().nullable(),
  // The ref Git actually used, e.g. "origin/staging" when the remote copy exists.
  baseRef: z.string().nullable(),
  isBaseBranchFromSettings: z.boolean(),
  mergeBaseCommit: z.string().nullable(),
  commits: z.array(branchCommitSchema),
  changedFileCount: z.number().int().nonnegative(),
  // Why the comparison is narrower than asked, in words for the reviewer; null when it is the full branch.
  note: z.string().nullable(),
});

export const settingsResponseSchema = z.object({
  savedSettings: reviewdeskSettingsSchema,
  defaultBaseBranch: z.string().nullable(),
  branchNames: z.array(z.string()),
  branchComparison: branchComparisonSchema,
});

export type ReviewdeskSettings = z.infer<typeof reviewdeskSettingsSchema>;
export type BranchCommit = z.infer<typeof branchCommitSchema>;
export type BranchComparison = z.infer<typeof branchComparisonSchema>;
export type SettingsResponse = z.infer<typeof settingsResponseSchema>;
