import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { encodeClaudeProjectFolderName } from "../decisions/readClaudeTranscripts";
import { MAXIMUM_SESSION_FILES } from "./constants";

export type SessionFile = { filePath: string; modifiedAt: Date };

// The newest Claude Code session files for a repository, from every config folder. A session started in a subfolder
// of the repository has its own project folder, named after that subfolder, so those count too.
export async function findSessionFiles(
  claudeConfigDirectoryPaths: readonly string[],
  repositoryRootPath: string,
  since: Date | null,
  maximumFileCount = MAXIMUM_SESSION_FILES,
) {
  const repositoryFolderName = encodeClaudeProjectFolderName(path.resolve(repositoryRootPath)).toLowerCase();
  const sessionFiles: SessionFile[] = [];
  for (const claudeConfigDirectoryPath of claudeConfigDirectoryPaths) {
    const projectsPath = path.join(claudeConfigDirectoryPath, "projects");
    const projectFolderNames = await readdir(projectsPath).catch(() => [] as string[]);
    for (const projectFolderName of projectFolderNames) {
      const lowerFolderName = projectFolderName.toLowerCase();
      if (lowerFolderName !== repositoryFolderName && !lowerFolderName.startsWith(`${repositoryFolderName}-`)) continue;
      const projectFolderPath = path.join(projectsPath, projectFolderName);
      const fileNames = await readdir(projectFolderPath).catch(() => [] as string[]);
      for (const fileName of fileNames.filter((candidateName) => candidateName.endsWith(".jsonl"))) {
        const filePath = path.join(projectFolderPath, fileName);
        const fileStats = await stat(filePath).catch(() => null);
        if (fileStats && (since === null || fileStats.mtime >= since)) {
          sessionFiles.push({ filePath, modifiedAt: fileStats.mtime });
        }
      }
    }
  }
  return sessionFiles
    .sort((first, second) => second.modifiedAt.getTime() - first.modifiedAt.getTime())
    .slice(0, maximumFileCount);
}

// Helper agents write their own files in <session id>/subagents/.
export async function findHelperAgentFiles(sessionFilePath: string) {
  const helperAgentsFolderPath = path.join(sessionFilePath.replace(/\.jsonl$/, ""), "subagents");
  const fileNames = await readdir(helperAgentsFolderPath).catch(() => [] as string[]);
  return fileNames.filter((fileName) => fileName.endsWith(".jsonl")).map((fileName) => path.join(helperAgentsFolderPath, fileName));
}
