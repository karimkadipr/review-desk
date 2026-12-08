import { readFile } from "node:fs/promises";
import path from "node:path";
import { REVIEWDESK_FOLDER_NAME } from "../cache/constants";
import { ensureReviewdeskFolder } from "../cache/ensureReviewdeskFolder";
import { writeFileAtomically } from "../cache/writeFileAtomically";
import { TRIAGE_RULES_FILE_NAME } from "./constants";

// No file means no rules: an empty string, which leaves the prompt and the cache keys as they were.
export async function readTriageRules(repositoryRootPath: string) {
  const rulesFilePath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, TRIAGE_RULES_FILE_NAME);
  const rulesText = await readFile(rulesFilePath, "utf8").catch((readError: NodeJS.ErrnoException) => {
    if (readError.code === "ENOENT") return "";
    throw readError;
  });
  return rulesText.trim();
}

export async function writeTriageRules(repositoryRootPath: string, rulesText: string) {
  const reviewdeskFolderPath = await ensureReviewdeskFolder(repositoryRootPath);
  const trimmedRulesText = rulesText.trim();
  await writeFileAtomically(path.join(reviewdeskFolderPath, TRIAGE_RULES_FILE_NAME), trimmedRulesText ? `${trimmedRulesText}\n` : "");
  return trimmedRulesText;
}
