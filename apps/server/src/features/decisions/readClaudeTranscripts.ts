import { readdir, readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { keepBranchRecords } from "../agentContext/keepBranchRecords";
import {
  MAXIMUM_TOTAL_TRANSCRIPT_CHARACTERS,
  MAXIMUM_TRANSCRIPT_FILE_BYTES,
  MAXIMUM_TRANSCRIPT_MESSAGE_CHARACTERS,
  MAXIMUM_TRANSCRIPT_SESSIONS,
  TRANSCRIPT_PLUMBING_MESSAGE_PATTERN,
  TRANSCRIPT_SYSTEM_TAG_PATTERN,
} from "./constants";

export type TranscriptMessage = {
  timestamp: string;
  role: "user" | "assistant";
  text: string;
};

export type ClaudeTranscripts = {
  sessionCount: number;
  transcriptMessages: TranscriptMessage[];
};

const EMPTY_CLAUDE_TRANSCRIPTS: ClaudeTranscripts = {
  sessionCount: 0,
  transcriptMessages: [],
};

// Only the fields read here; every other record type in a session file (tool results, snapshots, metadata) is skipped.
const transcriptRecordSchema = z.object({
  type: z.enum(["user", "assistant"]),
  isSidechain: z.boolean().optional(),
  timestamp: z.string(),
  message: z.object({
    content: z.union([
      z.string(),
      z.array(
        z
          .object({
            type: z.string(),
            text: z.string().optional(),
            thinking: z.string().optional(),
          })
          .passthrough(),
      ),
    ]),
  }),
});

// Claude Code keeps a project's sessions in <config>/projects/<the project path with every other character than
// letters and digits replaced by "-">. CLAUDE_CONFIG_DIR moves the config folder.
export function resolveClaudeConfigDirectoryPath(
  environment: NodeJS.ProcessEnv,
) {
  return environment.CLAUDE_CONFIG_DIR || path.join(homedir(), ".claude");
}

export function encodeClaudeProjectFolderName(projectPath: string) {
  return projectPath.replace(/[^a-zA-Z0-9]/g, "-");
}

// User text the developer typed, and the assistant's text and reasoning. Tool calls and tool output are left out.
function readMessageText(
  transcriptRecord: z.infer<typeof transcriptRecordSchema>,
) {
  const { content } = transcriptRecord.message;
  if (typeof content === "string")
    return transcriptRecord.type === "user" ? content : "";
  return content
    .map((contentBlock) => {
      if (contentBlock.type === "text") return contentBlock.text ?? "";
      if (
        contentBlock.type === "thinking" &&
        transcriptRecord.type === "assistant"
      )
        return contentBlock.thinking ?? "";
      return "";
    })
    .filter((blockText) => blockText.trim() !== "")
    .join("\n");
}

export function cleanMessageText(messageText: string) {
  if (TRANSCRIPT_PLUMBING_MESSAGE_PATTERN.test(messageText)) return "";
  const cleanedText = messageText
    .replace(TRANSCRIPT_SYSTEM_TAG_PATTERN, "")
    .trim();
  return cleanedText.length > MAXIMUM_TRANSCRIPT_MESSAGE_CHARACTERS
    ? `${cleanedText.slice(0, MAXIMUM_TRANSCRIPT_MESSAGE_CHARACTERS)}… [trimmed]`
    : cleanedText;
}

export function parseTranscriptFile(
  transcriptText: string,
  messagesSince: Date | null,
): TranscriptMessage[] {
  const transcriptMessages: TranscriptMessage[] = [];
  transcriptText.split(/\r?\n/).forEach((recordLine) => {
    if (!recordLine.startsWith("{")) return;
    let recordValue: unknown;
    try {
      recordValue = JSON.parse(recordLine);
    } catch {
      return;
    }
    const parsedRecord = transcriptRecordSchema.safeParse(recordValue);
    // Sidechains are subagents: their prompts and reports are summarized back into the main thread anyway.
    if (!parsedRecord.success || parsedRecord.data.isSidechain) return;
    if (messagesSince && new Date(parsedRecord.data.timestamp) < messagesSince)
      return;
    const text = cleanMessageText(readMessageText(parsedRecord.data));
    if (text !== "")
      transcriptMessages.push({
        timestamp: parsedRecord.data.timestamp,
        role: parsedRecord.data.type,
        text,
      });
  });
  return transcriptMessages;
}

async function findProjectFolderPath(
  claudeConfigDirectoryPath: string,
  repositoryRootPath: string,
) {
  const projectsPath = path.join(claudeConfigDirectoryPath, "projects");
  const expectedFolderName = encodeClaudeProjectFolderName(
    path.resolve(repositoryRootPath),
  ).toLowerCase();
  const projectFolderNames = await readdir(projectsPath).catch(
    () => [] as string[],
  );
  // Drive letters and folder names differ in case between tools on Windows.
  const matchingFolderName = projectFolderNames.find(
    (folderName) => folderName.toLowerCase() === expectedFolderName,
  );
  return matchingFolderName === undefined
    ? undefined
    : path.join(projectsPath, matchingFolderName);
}

async function listSessionFiles(projectFolderPath: string) {
  const sessionFileNames = (await readdir(projectFolderPath).catch(() => [] as string[])).filter(
    (fileName) => fileName.endsWith(".jsonl"),
  );
  return Promise.all(
    sessionFileNames.map(async (fileName) => {
      const filePath = path.join(projectFolderPath, fileName);
      const fileStats = await stat(filePath);
      return {
        filePath,
        modifiedAt: fileStats.mtime,
        byteCount: fileStats.size,
      };
    }),
  );
}

// Reads the newest sessions for this repository from every given Claude Code config folder, keeping only messages
// written on the branch under review since its work started (the branch's start, or the last commit). Missing
// folders mean none.
export async function readClaudeTranscripts({
  claudeConfigDirectoryPaths,
  repositoryRootPath,
  branchName,
  messagesSince,
}: {
  claudeConfigDirectoryPaths: readonly string[];
  repositoryRootPath: string;
  // null keeps every branch's messages (a detached HEAD).
  branchName: string | null;
  messagesSince: Date | null;
}): Promise<ClaudeTranscripts> {
  const projectFolderPaths = (
    await Promise.all(
      claudeConfigDirectoryPaths.map((claudeConfigDirectoryPath) =>
        findProjectFolderPath(claudeConfigDirectoryPath, repositoryRootPath),
      ),
    )
  ).filter((projectFolderPath): projectFolderPath is string => projectFolderPath !== undefined);
  if (projectFolderPaths.length === 0) return EMPTY_CLAUDE_TRANSCRIPTS;

  const sessionFiles = (await Promise.all(projectFolderPaths.map(listSessionFiles))).flat();
  const candidateSessionFiles = sessionFiles
    .filter(
      (sessionFile) => sessionFile.byteCount <= MAXIMUM_TRANSCRIPT_FILE_BYTES,
    )
    .filter(
      (sessionFile) =>
        messagesSince === null || sessionFile.modifiedAt >= messagesSince,
    )
    .sort(
      (first, second) =>
        second.modifiedAt.getTime() - first.modifiedAt.getTime(),
    );

  // Newest first, counting only sessions with something said on this branch: sessions about other branches in the
  // same folder don't use up the limit.
  const nonEmptySessionMessageLists: TranscriptMessage[][] = [];
  for (const sessionFile of candidateSessionFiles) {
    if (nonEmptySessionMessageLists.length >= MAXIMUM_TRANSCRIPT_SESSIONS) break;
    const sessionText = await readFile(sessionFile.filePath, "utf8").catch(() => "");
    const sessionMessages = parseTranscriptFile(keepBranchRecords(sessionText, branchName), messagesSince);
    if (sessionMessages.length > 0) nonEmptySessionMessageLists.push(sessionMessages);
  }

  // Newest messages first until the budget runs out, then back into time order.
  const newestFirstMessages = nonEmptySessionMessageLists
    .flat()
    .sort((first, second) => second.timestamp.localeCompare(first.timestamp));
  const keptMessages: TranscriptMessage[] = [];
  let keptCharacterCount = 0;
  for (const transcriptMessage of newestFirstMessages) {
    if (
      keptCharacterCount + transcriptMessage.text.length >
      MAXIMUM_TOTAL_TRANSCRIPT_CHARACTERS
    )
      break;
    keptMessages.push(transcriptMessage);
    keptCharacterCount += transcriptMessage.text.length;
  }

  return {
    sessionCount: nonEmptySessionMessageLists.length,
    transcriptMessages: keptMessages.reverse(),
  };
}
