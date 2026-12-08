import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decisionsRunEventSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { encodeClaudeProjectFolderName } from "../features/decisions/readClaudeTranscripts";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<
  ReturnType<typeof createTemporaryRepository>
>;

function parseServerSentEvents(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock) =>
      decisionsRunEventSchema.parse(
        JSON.parse(eventBlock.slice("data: ".length)),
      ),
    );
}

describe("POST /api/decisions", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;
  let claudeConfigDirectoryPath: string;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    claudeConfigDirectoryPath = await mkdtemp(
      path.join(tmpdir(), "reviewdesk-claude-config-"),
    );
    await temporaryRepository.writeRepositoryFile(
      "src/index.ts",
      "export {};\n",
    );
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile(
      "src/queue.ts",
      "export const lockMode = 'SKIP LOCKED';\n",
    );
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
    await rm(claudeConfigDirectoryPath, { recursive: true, force: true });
  });

  async function runDecisions() {
    const server = await createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("decisions"),
      claudeConfigDirectoryPath,
    });
    const decisionsRunEvents = parseServerSentEvents(
      (await server.inject({ method: "POST", url: "/api/decisions" })).body,
    );
    const completedEvent = decisionsRunEvents.at(-1);
    if (completedEvent?.type !== "completed")
      throw new Error(
        `Run did not complete: ${JSON.stringify(completedEvent)}`,
      );
    return {
      eventTypes: decisionsRunEvents.map((runEvent) => runEvent.type),
      decisionsRun: completedEvent.decisionsRun,
    };
  }

  it("with a decision log, shows exactly the logged decisions and nothing inferred from the diff", async () => {
    await temporaryRepository.writeRepositoryFile(
      ".ai/decisions.jsonl",
      [
        JSON.stringify({
          id: "d1",
          title: "Queue in Postgres",
          chosen: "SKIP LOCKED",
          reason: "No new infra",
          files: ["src/queue.ts"],
          risk: "high",
          timestamp: "2026-12-07T09:00:00Z",
        }),
        JSON.stringify({
          id: "d2",
          title: "Retry jobs",
          chosen: "Three tries",
          reason: "Transient errors",
          risk: "low",
        }),
      ].join("\n"),
    );

    const { eventTypes, decisionsRun } = await runDecisions();
    // What Claude reads streams in between, as it reads it.
    expect(eventTypes).toEqual(["started", "activity", "activity", "activity", "completed"]);
    expect(
      decisionsRun.decisions.map((decision) => [
        decision.id,
        decision.source,
        decision.risk,
      ]),
    ).toEqual([
      ["d1", "log", "high"],
      ["d2", "log", "low"],
    ]);
    expect(decisionsRun.droppedDecisionCount).toBe(1);
    expect(decisionsRun.sourceSummary).toMatchObject({
      logEntryCount: 2,
      isInferringFromDiff: false,
      transcriptMessageCount: 0,
    });

    const { decisionsRun: cachedRun } = await runDecisions();
    expect(cachedRun.isFromCache).toBe(true);
    expect(cachedRun.costUsd).toBe(0);
  });

  it("without a log, infers decisions from the diff and reads this repository's transcripts since the last commit", async () => {
    const projectFolderPath = path.join(
      claudeConfigDirectoryPath,
      "projects",
      encodeClaudeProjectFolderName(temporaryRepository.repositoryRootPath),
    );
    await mkdir(projectFolderPath, { recursive: true });
    await writeFile(
      path.join(projectFolderPath, "session.jsonl"),
      JSON.stringify({
        type: "user",
        timestamp: new Date(Date.now() + 1000).toISOString(),
        message: { content: "We decided to use SKIP LOCKED." },
      }),
    );

    const { decisionsRun } = await runDecisions();
    expect(
      decisionsRun.decisions.map((decision) => [
        decision.id,
        decision.source,
        decision.isEvidenceVerified,
      ]),
    ).toEqual([
      ["transcript-1", "transcript", true],
      ["inferred-1", "inferred", true],
    ]);
    expect(decisionsRun.decisions[0]?.timestamp).not.toBeNull();
    expect(decisionsRun.sourceSummary).toMatchObject({
      logEntryCount: 0,
      transcriptSessionCount: 1,
      transcriptMessageCount: 1,
      isInferringFromDiff: true,
      sentFileCount: 1,
    });
  });
});
