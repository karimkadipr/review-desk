import { open } from "node:fs/promises";
import path from "node:path";
import {
  decisionLogEntrySchema,
  type DecisionLogEntry,
} from "@reviewdesk/shared";
import {
  DECISION_LOG_RELATIVE_PATH,
  MAXIMUM_DECISION_LOG_BYTES,
} from "./constants";

export type DecisionLog = {
  logEntries: DecisionLogEntry[];
  invalidLineCount: number;
};

async function readFileStart(filePath: string, maximumBytes: number) {
  const fileHandle = await open(filePath, "r");
  try {
    const buffer = Buffer.alloc(maximumBytes);
    const { bytesRead } = await fileHandle.read(buffer, 0, maximumBytes, 0);
    return buffer.subarray(0, bytesRead).toString("utf8");
  } finally {
    await fileHandle.close();
  }
}

// One JSON object per line. A broken line is counted, not fatal; a repeated id keeps its latest line,
// so an agent can correct an entry by appending it again.
export function parseDecisionLog(decisionLogText: string): DecisionLog {
  const logEntryById = new Map<string, DecisionLogEntry>();
  let invalidLineCount = 0;

  decisionLogText.split(/\r?\n/).forEach((logLine) => {
    if (logLine.trim() === "") return;
    try {
      const parsedEntry = decisionLogEntrySchema.safeParse(JSON.parse(logLine));
      if (!parsedEntry.success) {
        invalidLineCount += 1;
        return;
      }
      logEntryById.delete(parsedEntry.data.id);
      logEntryById.set(parsedEntry.data.id, parsedEntry.data);
    } catch {
      invalidLineCount += 1;
    }
  });

  return { logEntries: [...logEntryById.values()], invalidLineCount };
}

export async function readDecisionLog(
  repositoryRootPath: string,
): Promise<DecisionLog> {
  const decisionLogPath = path.join(
    repositoryRootPath,
    ...DECISION_LOG_RELATIVE_PATH.split("/"),
  );
  try {
    return parseDecisionLog(
      await readFileStart(decisionLogPath, MAXIMUM_DECISION_LOG_BYTES),
    );
  } catch (readError) {
    if ((readError as NodeJS.ErrnoException).code === "ENOENT")
      return { logEntries: [], invalidLineCount: 0 };
    throw readError;
  }
}
