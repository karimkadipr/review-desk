import os from "node:os";
import path from "node:path";

// Accepts what people paste: Windows "Copy as path" wraps it in quotes, and "~" means the home folder.
export function resolveRequestedFolderPath(requestedPath: string, homeFolderPath = os.homedir()) {
  const unquotedPath = requestedPath.trim().replace(/^["']+|["']+$/g, "").trim();
  if (unquotedPath === "" || unquotedPath === "~") return path.resolve(homeFolderPath);
  if (/^~[\\/]/.test(unquotedPath)) return path.resolve(homeFolderPath, unquotedPath.slice(2));
  return path.resolve(homeFolderPath, unquotedPath);
}
