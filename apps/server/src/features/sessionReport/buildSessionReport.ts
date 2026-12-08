import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { FailedCommand, RoughSpot, SessionReportResponse, SessionTurn } from "@reviewdesk/shared";
import { findHelperAgentFiles, findSessionFiles } from "../agentContext/findSessionFiles";
import { keepBranchRecords } from "../agentContext/keepBranchRecords";
import { MAXIMUM_FAILED_COMMANDS, MAXIMUM_ROUGH_SPOTS, MAXIMUM_SESSION_REPORT_FILES, MAXIMUM_TURNS } from "./constants";
import { parseSessionActivity, type SessionActivity } from "./parseSessionActivity";

type BuildSessionReportInput = {
  claudeConfigDirectoryPaths: readonly string[];
  repositoryRootPath: string;
  // Only this branch's records count; null keeps every branch's (a detached HEAD).
  branchName: string | null;
  // Every file the branch changed, repository-relative.
  changedFilePaths: readonly string[];
  // When the branch started: earlier work belongs to the base branch.
  since: Date | null;
};

export const EMPTY_SESSION_REPORT: SessionReportResponse = {
  sessionCount: 0,
  roughSpots: [],
  failedCommands: [],
  turns: [],
  totals: { requests: 0, corrections: 0, interruptions: 0, rejectedToolCalls: 0, edits: 0, undoneEdits: 0, failedCommands: 0 },
};

const isCaseInsensitiveFileSystem = process.platform === "win32" || process.platform === "darwin";

function toPathKey(filePath: string) {
  return isCaseInsensitiveFileSystem ? filePath.toLowerCase() : filePath;
}

// Parsed sessions are kept until their file changes, so opening the tab again stays cheap.
const parsedActivityCache = new Map<string, { modifiedAtMilliseconds: number; byteCount: number; activity: SessionActivity }>();

async function readActivity(filePath: string, branchName: string | null, options: { isHelperAgent: boolean; since: Date | null }) {
  const fileStats = await stat(filePath);
  const cacheKey = `${filePath}\0${branchName ?? ""}\0${options.since?.toISOString() ?? ""}`;
  const cachedActivity = parsedActivityCache.get(cacheKey);
  if (cachedActivity && cachedActivity.modifiedAtMilliseconds === fileStats.mtimeMs && cachedActivity.byteCount === fileStats.size) {
    return cachedActivity.activity;
  }
  const activity = parseSessionActivity(keepBranchRecords(await readFile(filePath, "utf8"), branchName), options);
  parsedActivityCache.set(cacheKey, { modifiedAtMilliseconds: fileStats.mtimeMs, byteCount: fileStats.size, activity });
  return activity;
}

// How the agent's work on this branch went, from Claude Code's session files: the files it fought with, the commands
// that kept failing, and every request in order with the ones that read as corrections marked.
export async function buildSessionReport({
  claudeConfigDirectoryPaths,
  repositoryRootPath,
  branchName,
  changedFilePaths,
  since,
}: BuildSessionReportInput): Promise<SessionReportResponse> {
  // Every file since the branch started: sessions on other branches are skipped below and don't count toward the limit.
  const sessionFiles = await findSessionFiles(claudeConfigDirectoryPaths, repositoryRootPath, since, Number.POSITIVE_INFINITY);
  const changedPathByKey = new Map(changedFilePaths.map((changedFilePath) => [toPathKey(changedFilePath), changedFilePath]));
  function toChangedPath(filePath: string) {
    const relativePath = path.relative(repositoryRootPath, path.resolve(repositoryRootPath, filePath));
    if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath)) return undefined;
    return changedPathByKey.get(toPathKey(relativePath.split(path.sep).join("/")));
  }

  const roughSpotByPath = new Map<string, Omit<RoughSpot, "score">>();
  function readRoughSpot(changedPath: string) {
    const roughSpot = roughSpotByPath.get(changedPath) ?? {
      path: changedPath,
      editCount: 0,
      undoCount: 0,
      failedEditCount: 0,
      editsAfterCorrectionCount: 0,
    };
    roughSpotByPath.set(changedPath, roughSpot);
    return roughSpot;
  }

  const turns: SessionTurn[] = [];
  const failedCommandByKey = new Map<string, FailedCommand>();
  const totals = { ...EMPTY_SESSION_REPORT.totals };
  let sessionCount = 0;

  for (const sessionFile of sessionFiles) {
    if (sessionCount >= MAXIMUM_SESSION_REPORT_FILES) break;
    const mainActivity = await readActivity(sessionFile.filePath, branchName, { isHelperAgent: false, since }).catch(() => null);
    if (mainActivity === null) continue;
    const helperAgentActivities = (
      await Promise.all(
        (await findHelperAgentFiles(sessionFile.filePath)).map((helperAgentFilePath) =>
          readActivity(helperAgentFilePath, branchName, { isHelperAgent: true, since }).catch(() => null),
        ),
      )
    ).filter((activity): activity is SessionActivity => activity !== null);
    const activities = [mainActivity, ...helperAgentActivities];
    if (activities.every((activity) => activity.turns.length === 0 && activity.edits.length === 0 && activity.failedCommands.length === 0)) {
      continue;
    }
    sessionCount += 1;

    activities.forEach((activity) => {
      totals.interruptions += activity.interruptionCount;
      totals.rejectedToolCalls += activity.rejectedToolCallCount;
      activity.edits.forEach((edit) => {
        totals.edits += 1;
        if (edit.isUndo) totals.undoneEdits += 1;
        const changedPath = toChangedPath(edit.filePath);
        if (changedPath === undefined) return;
        const roughSpot = readRoughSpot(changedPath);
        roughSpot.editCount += 1;
        if (edit.isUndo) roughSpot.undoCount += 1;
        if (edit.isAfterCorrection) roughSpot.editsAfterCorrectionCount += 1;
      });
      activity.failedEditFilePaths.forEach((filePath) => {
        const changedPath = toChangedPath(filePath);
        if (changedPath !== undefined) readRoughSpot(changedPath).failedEditCount += 1;
      });
      activity.failedCommands.forEach((failedCommand) => {
        totals.failedCommands += 1;
        const commandKey = failedCommand.command.toLowerCase();
        const groupedCommand = failedCommandByKey.get(commandKey);
        failedCommandByKey.set(
          commandKey,
          groupedCommand
            ? {
                ...groupedCommand,
                failureCount: groupedCommand.failureCount + 1,
                ...(failedCommand.timestamp > groupedCommand.lastFailedAt
                  ? { lastFailedAt: failedCommand.timestamp, errorExcerpt: failedCommand.errorExcerpt }
                  : {}),
              }
            : { ...failedCommand, failureCount: 1, lastFailedAt: failedCommand.timestamp },
        );
      });
    });

    mainActivity.turns.forEach((turn) => {
      totals.requests += 1;
      if (turn.isCorrection) totals.corrections += 1;
      turns.push({
        timestamp: turn.timestamp,
        sessionTitle: mainActivity.title,
        request: turn.request,
        isCorrection: turn.isCorrection,
        wasInterrupted: turn.wasInterrupted,
        editCount: turn.editCount,
        failedCommandCount: turn.failedCommandCount,
        editedPaths: [...new Set(turn.editedFilePaths.flatMap((filePath) => toChangedPath(filePath) ?? []))],
      });
    });
  }

  // An undone edit or one made after a correction says more than one edit more.
  const roughSpots = [...roughSpotByPath.values()]
    .map((roughSpot) => ({
      ...roughSpot,
      score: roughSpot.editCount + roughSpot.undoCount * 4 + roughSpot.editsAfterCorrectionCount * 2 + roughSpot.failedEditCount,
    }))
    .filter((roughSpot) => roughSpot.editCount >= 4 || roughSpot.undoCount > 0 || roughSpot.editsAfterCorrectionCount > 0)
    .sort((first, second) => second.score - first.score || first.path.localeCompare(second.path))
    .slice(0, MAXIMUM_ROUGH_SPOTS);

  return {
    sessionCount,
    roughSpots,
    failedCommands: [...failedCommandByKey.values()]
      .sort((first, second) => second.failureCount - first.failureCount || second.lastFailedAt.localeCompare(first.lastFailedAt))
      .slice(0, MAXIMUM_FAILED_COMMANDS),
    turns: turns.sort((first, second) => first.timestamp.localeCompare(second.timestamp)).slice(-MAXIMUM_TURNS),
    totals,
  };
}
