import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { CACHE_FOLDER_NAME, REVIEWDESK_FOLDER_NAME } from "./constants";

// A missing, corrupt or outdated-shape file is a cache miss, never an error.
export async function readCachedResult<ResultSchema extends z.ZodType>(
  repositoryRootPath: string,
  cacheKey: string,
  resultSchema: ResultSchema,
): Promise<z.infer<ResultSchema> | undefined> {
  const cacheFilePath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, CACHE_FOLDER_NAME, `${cacheKey}.json`);
  const cacheFileText = await readFile(cacheFilePath, "utf8").catch(() => undefined);
  if (cacheFileText === undefined) return undefined;

  try {
    const parsedResult = resultSchema.safeParse(JSON.parse(cacheFileText));
    return parsedResult.success ? parsedResult.data : undefined;
  } catch {
    return undefined;
  }
}
