import { stat } from "node:fs/promises";
import { hashContent } from "./hashContent";

// Secret files are never read, so their hash comes from size and modification time: enough to notice an edit.
export async function hashFileMetadata(absoluteFilePath: string) {
  const fileStats = await stat(absoluteFilePath).catch(() => undefined);
  return hashContent(fileStats ? `metadata:${fileStats.size}:${fileStats.mtimeMs}` : "metadata:missing");
}
