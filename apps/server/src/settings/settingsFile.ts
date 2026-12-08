import { readFile } from "node:fs/promises";
import path from "node:path";
import { reviewdeskSettingsSchema, type ReviewdeskSettings } from "@reviewdesk/shared";
import { REVIEWDESK_FOLDER_NAME } from "../cache/constants";
import { ensureReviewdeskFolder } from "../cache/ensureReviewdeskFolder";
import { writeFileAtomically } from "../cache/writeFileAtomically";
import { SETTINGS_FILE_NAME } from "./constants";

const DEFAULT_SETTINGS: ReviewdeskSettings = { baseBranch: null };

// A missing or unreadable file means the defaults: a hand-edited typo shouldn't stop the app.
export async function readSettings(repositoryRootPath: string): Promise<ReviewdeskSettings> {
  const settingsText = await readFile(path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, SETTINGS_FILE_NAME), "utf8").catch(
    () => null,
  );
  if (settingsText === null) return DEFAULT_SETTINGS;
  try {
    return reviewdeskSettingsSchema.catch(DEFAULT_SETTINGS).parse(JSON.parse(settingsText));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function writeSettings(repositoryRootPath: string, settings: ReviewdeskSettings) {
  const reviewdeskFolderPath = await ensureReviewdeskFolder(repositoryRootPath);
  await writeFileAtomically(path.join(reviewdeskFolderPath, SETTINGS_FILE_NAME), `${JSON.stringify(settings, null, 2)}\n`);
  return settings;
}
