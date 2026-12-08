import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { AgentContextResponse, AgentRequest, FileAgentContext } from "@reviewdesk/shared";
import {
  MAXIMUM_AGENT_NOTES_PER_FILE,
  MAXIMUM_REQUESTS_BEFORE_COMMIT,
  MAXIMUM_REQUESTS_PER_FILE,
  MAXIMUM_SESSION_FILES,
  MAXIMUM_TASK_REQUEST_CHARACTERS,
  MAXIMUM_TASK_REQUESTS,
} from "./constants";
import { findHelperAgentFiles, findSessionFiles } from "./findSessionFiles";
import { keepBranchRecords } from "./keepBranchRecords";
import { parseSessionFile, type HelperAgentLaunch, type ParsedSession, type SessionEdit } from "./parseSessionFile";

type ReadAgentContextInput = {
  repositoryRootPath: string;
  // Only this branch's records count; null keeps every branch's (a detached HEAD).
  branchName: string | null;
  changedFilePaths: readonly string[];
  // The last commit's time: older sessions and edits explain work that is already committed.
  since: Date | null;
};

type EditWithSession = SessionEdit & { sessionTitle: string | null };

const EMPTY_AGENT_CONTEXT: AgentContextResponse = { sessionCount: 0, taskRequests: [], files: [] };

// Windows paths compare without case; Git reports paths with "/" separators.
const isCaseInsensitiveFileSystem = process.platform === "win32" || process.platform === "darwin";

function toPathKey(filePath: string) {
  return isCaseInsensitiveFileSystem ? filePath.toLowerCase() : filePath;
}

function keepLastUnique<Item>(items: readonly Item[], readKey: (item: Item) => string, maximumCount: number) {
  const lastItemByKey = new Map<string, Item>();
  items.forEach((item) => {
    const itemKey = readKey(item);
    lastItemByKey.delete(itemKey);
    lastItemByKey.set(itemKey, item);
  });
  return [...lastItemByKey.values()].slice(-maximumCount);
}

// Reads Claude Code's session history to say why each changed file was edited. Parsed sessions are kept in memory
// until their file changes on disk, so reading the context again on every refresh stays cheap.
export function createAgentContextReader(readClaudeConfigDirectoryPaths: () => Promise<string[]>) {
  const parsedSessionCache = new Map<string, { modifiedAtMilliseconds: number; byteCount: number; parsedSession: ParsedSession }>();

  async function readParsedSession(sessionFilePath: string, branchName: string | null, helperAgentLaunch?: HelperAgentLaunch) {
    const fileStats = await stat(sessionFilePath);
    // A helper agent's edits carry its launch, so the launch is part of the key.
    const cacheKey = `${sessionFilePath}\0${branchName ?? ""}\0${JSON.stringify(helperAgentLaunch ?? null)}`;
    const cachedSession = parsedSessionCache.get(cacheKey);
    if (cachedSession && cachedSession.modifiedAtMilliseconds === fileStats.mtimeMs &&
      cachedSession.byteCount === fileStats.size) {
      return cachedSession.parsedSession;
    }
    const parsedSession = parseSessionFile(keepBranchRecords(await readFile(sessionFilePath, "utf8"), branchName), helperAgentLaunch);
    parsedSessionCache.set(cacheKey, {
      modifiedAtMilliseconds: fileStats.mtimeMs,
      byteCount: fileStats.size,
      parsedSession,
    });
    return parsedSession;
  }

  // Helper agents write their own files in <session id>/subagents/, each with a .meta.json naming the tool call
  // that started it.
  async function readHelperAgentEdits(sessionFilePath: string, branchName: string | null, parentSession: ParsedSession) {
    const helperAgentEdits: SessionEdit[] = [];
    for (const helperAgentFilePath of await findHelperAgentFiles(sessionFilePath)) {
      const metadataText = await readFile(helperAgentFilePath.replace(/\.jsonl$/, ".meta.json"), "utf8").catch(() => "{}");
      let toolUseId: unknown;
      try {
        toolUseId = (JSON.parse(metadataText) as { toolUseId?: unknown }).toolUseId;
      } catch {
        toolUseId = undefined;
      }
      const helperAgentLaunch = (typeof toolUseId === "string" &&
        parentSession.helperAgentLaunchByToolUseId.get(toolUseId)) || { request: null, task: null };
      helperAgentEdits.push(...(await readParsedSession(helperAgentFilePath, branchName, helperAgentLaunch)).edits);
    }
    return helperAgentEdits;
  }

  return async function readAgentContext({
    repositoryRootPath,
    branchName,
    changedFilePaths,
    since,
  }: ReadAgentContextInput): Promise<AgentContextResponse> {
    // Every file since the last commit: sessions on other branches are skipped below and don't count toward the limit.
    const sessionFiles = await findSessionFiles(await readClaudeConfigDirectoryPaths(), repositoryRootPath, since, Number.POSITIVE_INFINITY);
    if (sessionFiles.length === 0) return EMPTY_AGENT_CONTEXT;

    const isSinceLastCommit = (timestamp: string) => since === null || new Date(timestamp) >= since;
    const allEdits: EditWithSession[] = [];
    const allRequests: AgentRequest[] = [];
    let sessionCount = 0;
    for (const sessionFile of sessionFiles) {
      if (sessionCount >= MAXIMUM_SESSION_FILES) break;
      const parsedSession = await readParsedSession(sessionFile.filePath, branchName).catch(() => null);
      if (parsedSession === null) continue;
      const sessionEdits = [...parsedSession.edits, ...(await readHelperAgentEdits(sessionFile.filePath, branchName, parsedSession))]
        .filter((sessionEdit) => isSinceLastCommit(sessionEdit.timestamp));
      const requestsSinceCommit = parsedSession.requests.filter((sessionRequest) => isSinceLastCommit(sessionRequest.timestamp));
      if (sessionEdits.length === 0 && requestsSinceCommit.length === 0) continue;
      // A session that goes on past a commit often states the task before it: "do X", commit, "now make it nicer".
      const requestsBeforeCommit = parsedSession.requests
        .filter((sessionRequest) => !isSinceLastCommit(sessionRequest.timestamp))
        .slice(-MAXIMUM_REQUESTS_BEFORE_COMMIT);
      const sessionRequests = [...requestsBeforeCommit, ...requestsSinceCommit];
      sessionCount += 1;
      allEdits.push(...sessionEdits.map((sessionEdit) => ({ ...sessionEdit, sessionTitle: parsedSession.title })));
      allRequests.push(...sessionRequests.map((sessionRequest) => ({ ...sessionRequest, sessionTitle: parsedSession.title })));
    }
    if (sessionCount === 0) return EMPTY_AGENT_CONTEXT;

    const changedPathByKey = new Map(changedFilePaths.map((changedFilePath) => [toPathKey(changedFilePath), changedFilePath]));
    const editsByChangedPath = new Map<string, EditWithSession[]>();
    allEdits.forEach((sessionEdit) => {
      const relativePath = path.relative(repositoryRootPath, path.resolve(repositoryRootPath, sessionEdit.filePath));
      if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath)) return;
      const changedPath = changedPathByKey.get(toPathKey(relativePath.split(path.sep).join("/")));
      if (changedPath === undefined) return;
      editsByChangedPath.set(changedPath, [...(editsByChangedPath.get(changedPath) ?? []), sessionEdit]);
    });

    const files: FileAgentContext[] = [...editsByChangedPath].map(([changedPath, fileEdits]) => {
      const editsInOrder = [...fileEdits].sort((first, second) => first.timestamp.localeCompare(second.timestamp));
      const requests = editsInOrder.flatMap((sessionEdit) =>
        sessionEdit.request ? [{ ...sessionEdit.request, sessionTitle: sessionEdit.sessionTitle }] : []);
      return {
        path: changedPath,
        requests: keepLastUnique(requests, (request) => request.text, MAXIMUM_REQUESTS_PER_FILE),
        agentNotes: keepLastUnique(
          editsInOrder.flatMap((sessionEdit) => (sessionEdit.agentNote ? [sessionEdit.agentNote] : [])),
          (agentNote) => agentNote,
          MAXIMUM_AGENT_NOTES_PER_FILE,
        ),
        helperAgentTasks: [...new Set(editsInOrder.flatMap((sessionEdit) =>
          sessionEdit.helperAgentTask ? [sessionEdit.helperAgentTask] : []))],
        editCount: editsInOrder.length,
        lastEditedAt: editsInOrder.at(-1)?.timestamp ?? "",
      };
    });

    return { sessionCount, taskRequests: selectTaskRequests(allRequests), files };
  };
}

// Newest requests first until the budget runs out, then back into time order.
function selectTaskRequests(allRequests: readonly AgentRequest[]) {
  const newestFirstRequests = keepLastUnique(
    [...allRequests].sort((first, second) => first.timestamp.localeCompare(second.timestamp)),
    (request) => request.text,
    Number.POSITIVE_INFINITY,
  ).reverse();
  const keptRequests: AgentRequest[] = [];
  let keptCharacterCount = 0;
  for (const request of newestFirstRequests) {
    if (keptRequests.length >= MAXIMUM_TASK_REQUESTS ||
      keptCharacterCount + request.text.length > MAXIMUM_TASK_REQUEST_CHARACTERS) break;
    keptRequests.push(request);
    keptCharacterCount += request.text.length;
  }
  return keptRequests.reverse();
}

export type AgentContextReader = ReturnType<typeof createAgentContextReader>;
