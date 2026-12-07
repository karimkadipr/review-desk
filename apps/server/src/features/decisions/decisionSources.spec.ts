import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseDecisionLog } from "./readDecisionLog";
import {
  encodeClaudeProjectFolderName,
  parseTranscriptFile,
  readClaudeTranscripts,
} from "./readClaudeTranscripts";

function transcriptLine(record: object) {
  return JSON.stringify(record);
}

describe("parseDecisionLog", () => {
  it("keeps valid lines, counts broken ones, and lets a later line with the same id win", () => {
    const decisionLog = parseDecisionLog(
      [
        '{"id":"a","title":"Use Postgres","chosen":"Postgres","alternatives":["MySQL"],"risk":"high"}',
        "not json",
        '{"id":"b","title":"Missing chosen"}',
        "",
        '{"id":"a","title":"Use Postgres 17","chosen":"Postgres","alternatives":[{"option":"SQLite"}],"risk":"extreme"}',
      ].join("\n"),
    );
    expect(decisionLog.invalidLineCount).toBe(2);
    expect(decisionLog.logEntries).toEqual([
      expect.objectContaining({
        id: "a",
        title: "Use Postgres 17",
        alternatives: ["SQLite"],
        risk: "medium",
        files: [],
      }),
    ]);
  });
});

describe("parseTranscriptFile", () => {
  it("keeps typed user text and assistant text, and drops tool output, plumbing, sidechains and old messages", () => {
    const transcriptText = [
      transcriptLine({
        type: "user",
        timestamp: "2026-12-01T00:00:00Z",
        message: { content: "too old" },
      }),
      transcriptLine({
        type: "user",
        timestamp: "2026-12-05T10:00:00Z",
        message: {
          content: "Use SQLite please<system-reminder>noise</system-reminder>",
        },
      }),
      transcriptLine({
        type: "user",
        timestamp: "2026-12-05T10:00:01Z",
        message: { content: "<command-name>/compact</command-name>" },
      }),
      transcriptLine({
        type: "user",
        timestamp: "2026-12-05T10:00:02Z",
        message: {
          content: [{ type: "tool_result", content: "file contents" }],
        },
      }),
      transcriptLine({
        type: "assistant",
        timestamp: "2026-12-05T10:00:03Z",
        message: {
          content: [
            { type: "thinking", thinking: "SQLite fits." },
            { type: "tool_use", name: "Edit" },
            { type: "text", text: "Done." },
          ],
        },
      }),
      transcriptLine({
        type: "assistant",
        isSidechain: true,
        timestamp: "2026-12-05T10:00:04Z",
        message: { content: [{ type: "text", text: "subagent" }] },
      }),
      transcriptLine({
        type: "file-history-snapshot",
        timestamp: "2026-12-05T10:00:05Z",
      }),
      "{broken",
    ].join("\n");

    expect(
      parseTranscriptFile(transcriptText, new Date("2026-12-04T00:00:00Z")),
    ).toEqual([
      {
        timestamp: "2026-12-05T10:00:00Z",
        role: "user",
        text: "Use SQLite please",
      },
      {
        timestamp: "2026-12-05T10:00:03Z",
        role: "assistant",
        text: "SQLite fits.\nDone.",
      },
    ]);
  });
});

describe("readClaudeTranscripts", () => {
  let claudeConfigDirectoryPath: string;
  const repositoryRootPath = path.resolve(tmpdir(), "Some Repo.v2");

  beforeEach(async () => {
    claudeConfigDirectoryPath = await mkdtemp(
      path.join(tmpdir(), "reviewdesk-claude-config-"),
    );
  });

  afterEach(async () => {
    await rm(claudeConfigDirectoryPath, { recursive: true, force: true });
  });

  async function writeSession(
    fileName: string,
    modifiedAt: Date,
    lines: string[],
  ) {
    // Claude Code's folder name can differ in case from the path the server resolves (drive letters on Windows).
    const projectFolderPath = path.join(
      claudeConfigDirectoryPath,
      "projects",
      encodeClaudeProjectFolderName(repositoryRootPath).toUpperCase(),
    );
    await mkdir(projectFolderPath, { recursive: true });
    const sessionPath = path.join(projectFolderPath, fileName);
    await writeFile(sessionPath, lines.join("\n"));
    await utimes(sessionPath, modifiedAt, modifiedAt);
  }

  it("finds the project folder whatever its case, skips sessions untouched since the last commit, and orders by time", async () => {
    await writeSession("old.jsonl", new Date("2026-11-01T00:00:00Z"), [
      transcriptLine({
        type: "user",
        timestamp: "2026-11-01T00:00:00Z",
        message: { content: "old session" },
      }),
    ]);
    await writeSession("new.jsonl", new Date("2026-12-06T00:00:00Z"), [
      transcriptLine({
        type: "user",
        timestamp: "2026-12-05T00:00:00Z",
        message: { content: "first" },
      }),
      transcriptLine({
        type: "assistant",
        timestamp: "2026-12-05T00:01:00Z",
        message: { content: [{ type: "text", text: "second" }] },
      }),
    ]);

    const claudeTranscripts = await readClaudeTranscripts({
      claudeConfigDirectoryPath,
      repositoryRootPath,
      messagesSince: new Date("2026-12-01T00:00:00Z"),
    });
    expect(claudeTranscripts.sessionCount).toBe(1);
    expect(
      claudeTranscripts.transcriptMessages.map(
        (transcriptMessage) => transcriptMessage.text,
      ),
    ).toEqual(["first", "second"]);
  });

  it("returns nothing when Claude Code has no folder for the repository", async () => {
    await expect(
      readClaudeTranscripts({
        claudeConfigDirectoryPath,
        repositoryRootPath,
        messagesSince: null,
      }),
    ).resolves.toEqual({ sessionCount: 0, transcriptMessages: [] });
  });
});
