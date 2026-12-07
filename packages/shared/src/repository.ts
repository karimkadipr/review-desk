import { z } from "zod";

// The repository Reviewdesk reviews can be changed from the UI; the server keeps the folders picked before.
export const repositoryResponseSchema = z.object({
  repositoryPath: z.string(),
  recentRepositoryPaths: z.array(z.string()),
});

export const repositorySwitchRequestSchema = z.object({
  repositoryPath: z.string().min(1),
});

export const folderEntrySchema = z.object({
  name: z.string(),
  path: z.string(),
  isGitRepository: z.boolean(),
});

// One level of the folder browser in the repository picker.
export const folderListingResponseSchema = z.object({
  folderPath: z.string(),
  parentFolderPath: z.string().nullable(),
  isGitRepository: z.boolean(),
  subfolders: z.array(folderEntrySchema),
});

export type RepositoryResponse = z.infer<typeof repositoryResponseSchema>;
export type RepositorySwitchRequest = z.infer<typeof repositorySwitchRequestSchema>;
export type FolderEntry = z.infer<typeof folderEntrySchema>;
export type FolderListingResponse = z.infer<typeof folderListingResponseSchema>;
