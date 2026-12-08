import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";

// Every Claude Code config folder on this machine: CLAUDE_CONFIG_DIR, ~/.claude, and ~/.claude-<anything>, which is
// how people keep a second account. Sessions are looked for in all of them, so the developer sets nothing up.
export async function findClaudeConfigDirectoryPaths(
  environment: NodeJS.ProcessEnv,
  homeDirectoryPath = homedir(),
): Promise<string[]> {
  const homeEntries = await readdir(homeDirectoryPath, { withFileTypes: true }).catch(() => []);
  const candidatePaths = [
    environment.CLAUDE_CONFIG_DIR,
    ...homeEntries
      .filter((homeEntry) => homeEntry.isDirectory() && /^\.claude($|-)/.test(homeEntry.name))
      .map((homeEntry) => path.join(homeDirectoryPath, homeEntry.name)),
  ].filter((candidatePath): candidatePath is string => Boolean(candidatePath));

  const seenPathKeys = new Set<string>();
  return candidatePaths.filter((candidatePath) => {
    const pathKey = path.resolve(candidatePath).toLowerCase();
    if (seenPathKeys.has(pathKey)) return false;
    seenPathKeys.add(pathKey);
    return true;
  });
}
