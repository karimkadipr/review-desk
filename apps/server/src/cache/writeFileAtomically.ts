import { randomUUID } from "node:crypto";
import { rename, writeFile } from "node:fs/promises";

// Write then rename, so a crash or a parallel write never leaves a half-written file.
export async function writeFileAtomically(filePath: string, fileText: string) {
  const temporaryFilePath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporaryFilePath, fileText);
  await rename(temporaryFilePath, filePath);
}
