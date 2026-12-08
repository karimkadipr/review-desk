import { readFile } from "node:fs/promises";
import path from "node:path";
import { isSnippetInDiff } from "../features/learn/isSnippetInDiff";
import { isSecretPath } from "../git/isSecretPath";

const MAXIMUM_CHECKED_FILE_BYTES = 2_000_000;

// Reads the named files once, so the check itself stays synchronous. A snippet counts as found when its lines appear,
// in order, in the file as it is now or in its branch diff. Paths outside the repository and secret files are never read.
export async function createSnippetChecker(
  repositoryRootPath: string,
  filePaths: readonly string[],
  diffTextByPath: ReadonlyMap<string, string>,
) {
  const fileTextByPath = new Map<string, string>();
  await Promise.all(
    [...new Set(filePaths)].map(async (filePath) => {
      const absoluteFilePath = path.resolve(repositoryRootPath, filePath);
      const relativePath = path.relative(repositoryRootPath, absoluteFilePath);
      if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath) || isSecretPath(filePath)) return;
      const fileBuffer = await readFile(absoluteFilePath).catch(() => undefined);
      if (fileBuffer && fileBuffer.length <= MAXIMUM_CHECKED_FILE_BYTES) fileTextByPath.set(filePath, fileBuffer.toString("utf8"));
    }),
  );
  return (filePath: string, snippet: string) =>
    [fileTextByPath.get(filePath), diffTextByPath.get(filePath)].some(
      (searchedText) => searchedText !== undefined && isSnippetInDiff(snippet, searchedText),
    );
}
