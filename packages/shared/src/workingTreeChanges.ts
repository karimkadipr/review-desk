import { z } from "zod";

export const changeKindSchema = z.enum([
  "added",
  "modified",
  "deleted",
  "renamed",
  "type-changed",
  "unmerged",
  "untracked",
]);

// Like VS Code's Source Control: a partly staged file has changes both in the index and only on disk.
export const stagingStateSchema = z.enum(["staged", "unstaged", "partially-staged"]);

// excluded: matches the secrets denylist, so its content is never read or sent.
export const diffKindSchema = z.enum(["text", "binary", "excluded", "too-large", "unreadable"]);

export const changedFileSchema = z.object({
  path: z.string(),
  previousPath: z.string().nullable(),
  changeKind: changeKindSchema,
  diffKind: diffKindSchema,
  additions: z.number().int().nonnegative(),
  deletions: z.number().int().nonnegative(),
  diffHash: z.string().nullable(),
  stagingState: stagingStateSchema,
});

export const workingTreeChangesResponseSchema = z.object({
  repositoryName: z.string(),
  branchName: z.string(),
  hasCommits: z.boolean(),
  changedFiles: z.array(changedFileSchema),
});

export const fileDiffResponseSchema = z.object({
  path: z.string(),
  diffKind: diffKindSchema,
  diffText: z.string().nullable(),
});

// Every file the branch changed, committed or not: from where it left its base branch to the working tree. Staging
// doesn't apply to a committed file, so it isn't given.
export const branchChangedFileSchema = changedFileSchema.omit({ stagingState: true });

export const branchChangesResponseSchema = z.object({
  changedFiles: z.array(branchChangedFileSchema),
});

// Stage or unstage whole files; the server only accepts paths it currently lists as changed.
export const stagingRequestSchema = z.object({
  paths: z.array(z.string().min(1)).min(1),
});

export const apiErrorResponseSchema = z.object({
  message: z.string(),
});

export type ChangeKind = z.infer<typeof changeKindSchema>;
export type StagingState = z.infer<typeof stagingStateSchema>;
export type StagingRequest = z.infer<typeof stagingRequestSchema>;
export type DiffKind = z.infer<typeof diffKindSchema>;
export type ChangedFile = z.infer<typeof changedFileSchema>;
export type WorkingTreeChangesResponse = z.infer<typeof workingTreeChangesResponseSchema>;
export type FileDiffResponse = z.infer<typeof fileDiffResponseSchema>;
export type BranchChangedFile = z.infer<typeof branchChangedFileSchema>;
export type BranchChangesResponse = z.infer<typeof branchChangesResponseSchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
