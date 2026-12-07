import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { CACHE_FOLDER_NAME, REVIEWDESK_FOLDER_NAME, SELF_IGNORING_GITIGNORE_CONTENT } from "./constants";

export async function ensureReviewdeskFolder(repositoryRootPath: string) {
  const reviewdeskFolderPath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME);
  await mkdir(path.join(reviewdeskFolderPath, CACHE_FOLDER_NAME), { recursive: true });
  await writeFile(path.join(reviewdeskFolderPath, ".gitignore"), SELF_IGNORING_GITIGNORE_CONTENT);
  return reviewdeskFolderPath;
}
