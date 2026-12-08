import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { triageRunEventSchema } from "@reviewdesk/shared";
import { agentContextResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { encodeClaudeProjectFolderName } from "../features/decisions/readClaudeTranscripts";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

function parseServerSentEvents(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock) => triageRunEventSchema.parse(JSON.parse(eventBlock.slice("data: ".length))));
}

describe("POST /api/triage", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile("src/index.ts", "export {};\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("src/index.ts", "export const isChanged = true;\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  async function postTriage(scenario: string, agentContextConfigDirectoryPaths: string[] = []) {
    const server = await createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable(scenario),
      agentContextConfigDirectoryPaths,
    });
    return server.inject({ method: "POST", url: "/api/triage" });
  }

  it("reads the coding agent's session history, serves it, and judges each diff against it", async () => {
    await temporaryRepository.writeRepositoryFile("src/other.ts", "export const byShell = 1;\n");
    const configPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-claude-config-"));
    try {
      const projectFolderPath = path.join(configPath, "projects", encodeClaudeProjectFolderName(temporaryRepository.repositoryRootPath));
      await mkdir(projectFolderPath, { recursive: true });
      const now = new Date().toISOString();
      await writeFile(path.join(projectFolderPath, "session.jsonl"), [
        { type: "user", timestamp: now, message: { content: "Mark the index as changed" } },
        {
          type: "assistant",
          timestamp: now,
          message: { content: [{ type: "tool_use", id: "t1", name: "Edit", input: { file_path: path.join(temporaryRepository.repositoryRootPath, "src", "index.ts") } }] },
        },
      ].map((record) => JSON.stringify(record)).join("\n"));

      const server = await createServer({
        repositoryPath: temporaryRepository.repositoryRootPath,
        logLevel: "silent",
        agentContextConfigDirectoryPaths: [configPath],
      });
      const agentContext = agentContextResponseSchema.parse((await server.inject({ method: "GET", url: "/api/agent-context" })).json());
      expect(agentContext).toMatchObject({
        sessionCount: 1,
        taskRequests: [{ text: "Mark the index as changed" }],
        files: [{ path: "src/index.ts", requests: [{ text: "Mark the index as changed" }], editCount: 1 }],
      });

      const triageRunEvents = parseServerSentEvents((await postTriage("triage", [configPath])).body);
      const completedEvent = triageRunEvents.at(-1);
      const triagedFiles = completedEvent?.type === "completed" ? completedEvent.triageRun.triagedFiles : [];
      expect(triagedFiles.find((triagedFile) => triagedFile.path === "src/index.ts")).toMatchObject({
        intentMatch: "matches",
        intentNote: "Mark the index as changed",
      });
      expect(triagedFiles.find((triagedFile) => triagedFile.path === "src/other.ts")).toMatchObject({ intentMatch: "unclear" });
    } finally {
      await rm(configPath, { recursive: true, force: true });
    }
  });

  it("streams progress and the final result as server-sent events", async () => {
    const triageResponse = await postTriage("triage");

    expect(triageResponse.statusCode).toBe(200);
    expect(triageResponse.headers["content-type"]).toContain("text/event-stream");
    const triageRunEvents = parseServerSentEvents(triageResponse.body);
    expect(triageRunEvents.map((triageRunEvent) => triageRunEvent.type)).toEqual([
      "started",
      "batch-completed",
      "completed",
    ]);
    const completedEvent = triageRunEvents.at(-1);
    expect(completedEvent?.type === "completed" && completedEvent.triageRun.triagedFiles[0]).toMatchObject({
      path: "src/index.ts",
      score: 6,
    });
  });

  it("ends the stream with a failed event carrying the fix when Claude Code is logged out", async () => {
    const triageResponse = await postTriage("not-logged-in");

    const triageRunEvents = parseServerSentEvents(triageResponse.body);
    expect(triageRunEvents.at(-1)).toMatchObject({ type: "failed" });
    expect(JSON.stringify(triageRunEvents.at(-1))).toContain("run `claude` once");
  });

  it("answers 400 before streaming when .review-tiers.yml is broken", async () => {
    await temporaryRepository.writeRepositoryFile(".review-tiers.yml", "always_hihg:\n  - src/**\n");

    const triageResponse = await postTriage("triage");

    expect(triageResponse.statusCode).toBe(400);
    expect(triageResponse.json().message).toContain(".review-tiers.yml");
  });

  it("saves the reviewer's rules in the repository's .reviewdesk folder and reads them back", async () => {
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });
    expect((await server.inject({ method: "GET", url: "/api/triage-rules" })).json()).toEqual({ rulesText: "" });

    const saveResponse = await server.inject({
      method: "PUT",
      url: "/api/triage-rules",
      payload: { rulesText: "  UI-only changes score 1-3.\n" },
    });
    expect(saveResponse.json()).toEqual({ rulesText: "UI-only changes score 1-3." });
    expect((await server.inject({ method: "GET", url: "/api/triage-rules" })).json()).toEqual({
      rulesText: "UI-only changes score 1-3.",
    });
    const rulesFileText = await readFile(
      path.join(temporaryRepository.repositoryRootPath, ".reviewdesk", "triage-rules.md"),
      "utf8",
    );
    expect(rulesFileText).toBe("UI-only changes score 1-3.\n");

    const tooLongResponse = await server.inject({ method: "PUT", url: "/api/triage-rules", payload: { rulesText: "x".repeat(5000) } });
    expect(tooLongResponse.statusCode).toBe(400);
  });
});
