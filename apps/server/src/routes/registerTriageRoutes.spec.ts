import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { triageRunEventSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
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

  async function postTriage(scenario: string) {
    const server = await createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable(scenario),
    });
    return server.inject({ method: "POST", url: "/api/triage" });
  }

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
});
