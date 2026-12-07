import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { FolderListingResponse } from "@reviewdesk/shared";
import { HIDDEN_SUBFOLDER_NAMES, MAXIMUM_LISTED_SUBFOLDERS } from "./constants";

export class FolderNotFoundError extends Error {
  constructor(folderPath: string) {
    super(`${folderPath} is not a folder Reviewdesk can open.`);
    this.name = "FolderNotFoundError";
  }
}

// A ".git" folder, or a ".git" file in a worktree or submodule, marks a repository root. Cheaper than running Git.
async function isGitRepositoryRoot(folderPath: string) {
  return stat(path.join(folderPath, ".git")).then(
    () => true,
    () => false,
  );
}

export async function listFolder(folderPath: string): Promise<FolderListingResponse> {
  const folderEntries = await readdir(folderPath, { withFileTypes: true }).catch(() => {
    throw new FolderNotFoundError(folderPath);
  });
  const subfolderNames = folderEntries
    .filter((folderEntry) => folderEntry.isDirectory())
    .map((folderEntry) => folderEntry.name)
    .filter((folderName) => !folderName.startsWith(".") && !HIDDEN_SUBFOLDER_NAMES.has(folderName))
    .sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }))
    .slice(0, MAXIMUM_LISTED_SUBFOLDERS);

  const subfolders = await Promise.all(
    subfolderNames.map(async (folderName) => {
      const subfolderPath = path.join(folderPath, folderName);
      return { name: folderName, path: subfolderPath, isGitRepository: await isGitRepositoryRoot(subfolderPath) };
    }),
  );
  const parentFolderPath = path.dirname(folderPath);
  return {
    folderPath,
    parentFolderPath: parentFolderPath === folderPath ? null : parentFolderPath,
    isGitRepository: await isGitRepositoryRoot(folderPath),
    subfolders,
  };
}
