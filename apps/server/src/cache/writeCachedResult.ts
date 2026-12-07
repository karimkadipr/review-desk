import path from "node:path";
import { CACHE_FOLDER_NAME } from "./constants";
import { ensureReviewdeskFolder } from "./ensureReviewdeskFolder";
import { writeFileAtomically } from "./writeFileAtomically";

export async function writeCachedResult(repositoryRootPath: string, cacheKey: string, cachedResult: unknown) {
  const reviewdeskFolderPath = await ensureReviewdeskFolder(repositoryRootPath);
  const cacheFilePath = path.join(reviewdeskFolderPath, CACHE_FOLDER_NAME, `${cacheKey}.json`);
  await writeFileAtomically(cacheFilePath, JSON.stringify(cachedResult));
}
