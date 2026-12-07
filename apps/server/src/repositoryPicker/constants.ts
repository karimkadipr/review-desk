import os from "node:os";
import path from "node:path";

// Kept per user, not per repository: it lists repositories, so it can't live inside one.
export const DEFAULT_RECENT_REPOSITORIES_FILE_PATH = path.join(os.homedir(), ".reviewdesk", "recent-repositories.json");

export const MAXIMUM_RECENT_REPOSITORIES = 10;

// A folder with thousands of children (node_modules, a downloads folder) stays usable in the picker.
export const MAXIMUM_LISTED_SUBFOLDERS = 500;

// Folders that never hold a repository worth reviewing and only clutter the browser.
export const HIDDEN_SUBFOLDER_NAMES = new Set(["node_modules", "$RECYCLE.BIN", "System Volume Information"]);
