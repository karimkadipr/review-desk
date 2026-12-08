import { readFile } from "node:fs/promises";
import path from "node:path";
import { isSecretPath } from "./isSecretPath";

export const MAXIMUM_READ_FILE_BYTES = 2_000_000;

export type RepositoryTextFileRead =
  | { status: "read"; text: string }
  | { status: "refused"; reason: "outside" | "secret" | "missing" | "too-large" | "binary" };

// A text file of the repository as it is on disk now. Paths outside the repository and secret files are never read,
// and a file too large or binary to show as text is refused.
export async function readRepositoryTextFile(repositoryRootPath: string, filePath: string): Promise<RepositoryTextFileRead> {
  const absoluteFilePath = path.resolve(repositoryRootPath, filePath);
  const relativePath = path.relative(repositoryRootPath, absoluteFilePath);
  if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return { status: "refused", reason: "outside" };
  }
  if (isSecretPath(relativePath.split(path.sep).join("/"))) return { status: "refused", reason: "secret" };
  const fileBuffer = await readFile(absoluteFilePath).catch(() => undefined);
  if (fileBuffer === undefined) return { status: "refused", reason: "missing" };
  if (fileBuffer.length > MAXIMUM_READ_FILE_BYTES) return { status: "refused", reason: "too-large" };
  if (fileBuffer.subarray(0, 8000).includes(0)) return { status: "refused", reason: "binary" };
  return { status: "read", text: fileBuffer.toString("utf8") };
}
