import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { learnRunEventSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

function parseServerSentEvents(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock) => learnRunEventSchema.parse(JSON.parse(eventBlock.slice("data: ".length))));
}

describe("POST /api/learn", { timeout: 30_000 }, () => {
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

  async function createTestServer(scenario: string) {
    return createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable(scenario),
    });
  }

  it("streams the briefing, and hides a topic once it is marked as known", async () => {
    const server = await createTestServer("learn");

    const learnRunEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/learn" })).body);
    expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toEqual(["started", "batch-completed", "completed"]);
    const completedEvent = learnRunEvents.at(-1);
    const learnItem = completedEvent?.type === "completed" ? completedEvent.learnRun.learnItems[0] : undefined;
    expect(learnItem).toMatchObject({ title: "Topic in src/index.ts", isSnippetInDiff: true });

    const knownTopicResponse = await server.inject({
      method: "PUT",
      url: "/api/review-state/known-learn-topic",
      payload: { knownLearnTopic: { id: learnItem?.id, title: learnItem?.title, kind: learnItem?.kind }, isKnown: true },
    });
    expect(knownTopicResponse.statusCode).toBe(200);

    const rerunEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/learn" })).body);
    const rerunCompletedEvent = rerunEvents.at(-1);
    expect(
      rerunCompletedEvent?.type === "completed" && rerunCompletedEvent.learnRun.learnItems.map((rerunItem) => rerunItem.title),
    ).toEqual(["Zod schemas"]);
  });

  it("ends the stream with a failed event carrying the fix when Claude Code is logged out", async () => {
    const server = await createTestServer("not-logged-in");

    const learnRunEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/learn" })).body);

    expect(learnRunEvents.at(-1)).toMatchObject({ type: "failed" });
    expect(JSON.stringify(learnRunEvents.at(-1))).toContain("run `claude` once");
  });
});
