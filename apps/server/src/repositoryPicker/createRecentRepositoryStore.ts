import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { writeFileAtomically } from "../cache/writeFileAtomically";
import { MAXIMUM_RECENT_REPOSITORIES } from "./constants";

const recentRepositoriesFileSchema = z.object({ recentRepositoryPaths: z.array(z.string()) });

// Windows paths differ in case only between spellings of the same folder.
function isSamePath(firstPath: string, secondPath: string) {
  return process.platform === "win32" ? firstPath.toLowerCase() === secondPath.toLowerCase() : firstPath === secondPath;
}

export function createRecentRepositoryStore(recentRepositoriesFilePath: string) {
  // A missing or corrupt file is an empty list: the list is a convenience, never a reason to fail.
  async function readRecentRepositoryPaths() {
    const fileText = await readFile(recentRepositoriesFilePath, "utf8").catch(() => undefined);
    if (fileText === undefined) return [];
    try {
      const parsedFile = recentRepositoriesFileSchema.safeParse(JSON.parse(fileText));
      return parsedFile.success ? parsedFile.data.recentRepositoryPaths : [];
    } catch {
      return [];
    }
  }

  async function rememberRepositoryPath(repositoryPath: string) {
    const recentRepositoryPaths = [
      repositoryPath,
      ...(await readRecentRepositoryPaths()).filter((recentPath) => !isSamePath(recentPath, repositoryPath)),
    ].slice(0, MAXIMUM_RECENT_REPOSITORIES);
    await mkdir(path.dirname(recentRepositoriesFilePath), { recursive: true });
    await writeFileAtomically(recentRepositoriesFilePath, `${JSON.stringify({ recentRepositoryPaths }, null, 2)}\n`);
    return recentRepositoryPaths;
  }

  return { readRecentRepositoryPaths, rememberRepositoryPath };
}

export type RecentRepositoryStore = ReturnType<typeof createRecentRepositoryStore>;
