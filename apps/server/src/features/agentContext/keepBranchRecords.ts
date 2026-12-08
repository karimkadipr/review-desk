import type { OpenedRepository } from "../../git/types";
import { DETACHED_HEAD_BRANCH_NAME } from "../../git/openRepository";

const GIT_BRANCH_FIELD = '"gitBranch":"';
const GIT_BRANCH_VALUE_PATTERN = /^"gitBranch":"((?:[^"\\]|\\.)*)"/;
const MESSAGE_FIELD = '"message":';

// The branch whose sessions count, or null to keep every session: a detached HEAD has no branch to match.
export function readSessionBranchName(repository: OpenedRepository) {
  return repository.branchName === DETACHED_HEAD_BRANCH_NAME ? null : repository.branchName;
}

// The branch a session record was written on, or null when it doesn't say (older Claude Code versions, titles).
function readRecordBranchName(recordLine: string): string | null {
  const fieldIndex = recordLine.indexOf(GIT_BRANCH_FIELD);
  if (fieldIndex === -1) return null;
  const messageIndex = recordLine.indexOf(MESSAGE_FIELD);
  // Claude Code writes gitBranch before the message, so the first match is the record's own field, read without
  // parsing the whole line. A match inside the message text falls through to a full parse.
  if (messageIndex === -1 || fieldIndex < messageIndex) {
    const branchMatch = GIT_BRANCH_VALUE_PATTERN.exec(recordLine.slice(fieldIndex));
    if (branchMatch) return (JSON.parse(`"${branchMatch[1]}"`) as string) || null;
  }
  try {
    const recordValue = JSON.parse(recordLine) as { gitBranch?: unknown };
    return typeof recordValue.gitBranch === "string" && recordValue.gitBranch !== "" ? recordValue.gitBranch : null;
  } catch {
    return null;
  }
}

// Claude Code keeps one session folder per repository folder, whatever branch is checked out, and one session can
// switch branches midway. Every record says which branch it was written on, so records from other branches are
// dropped: their talk is about other work. Records that don't say are kept.
export function keepBranchRecords(sessionText: string, branchName: string | null) {
  if (branchName === null) return sessionText;
  return sessionText
    .split(/\r?\n/)
    .filter((recordLine) => {
      const recordBranchName = readRecordBranchName(recordLine);
      return recordBranchName === null || recordBranchName === branchName;
    })
    .join("\n");
}
