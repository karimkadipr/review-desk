import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reviewBatchesRunEventSchema, storedReviewBatchesResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

function parseServerSentEvents(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock) => reviewBatchesRunEventSchema.parse(JSON.parse(eventBlock.slice("data: ".length))));
}

describe("/api/review-batches", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile("README.md", "# Test\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("src/api.ts", 'import { roles } from "./roles";\nexport const api = roles;\n');
    await temporaryRepository.writeRepositoryFile("src/roles.ts", "export const roles = [];\n");
    await temporaryRepository.writeRepositoryFile("src/zeta.ts", "export const zeta = 1;\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  async function createTestServer(scenario: string) {
    return createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable(scenario),
      agentContextConfigDirectoryPaths: [],
    });
  }

  it("makes batches of the changed files only, lists the ones left out, and keeps them for the next page load", async () => {
    const server = await createTestServer("review-batches");

    const emptyResponse = storedReviewBatchesResponseSchema.parse((await server.inject({ method: "GET", url: "/api/review-batches" })).json());
    expect(emptyResponse.reviewBatchesRun).toBeNull();

    const runEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/review-batches" })).body);
    expect(runEvents.map((runEvent) => runEvent.type)).toEqual(["started", "completed"]);
    const completedEvent = runEvents.at(-1);
    const reviewBatchesRun = completedEvent?.type === "completed" ? completedEvent.reviewBatchesRun : undefined;

    expect(reviewBatchesRun?.sections).toHaveLength(1);
    const [createBatch, deleteBatch, ...otherBatches] = reviewBatchesRun?.sections[0]?.batches ?? [];
    expect(otherBatches).toEqual([]);
    // The import scan found that src/api.ts imports src/roles.ts and said so in the prompt.
    expect(createBatch?.summary).toBe("Imports: src/roles.ts");
    expect(createBatch?.files.map((batchFile) => batchFile.path)).toEqual(["src/api.ts", "src/roles.ts"]);
    // No session history, so no request can be quoted.
    expect(createBatch?.requests).toEqual([]);
    expect(deleteBatch?.files.map((batchFile) => batchFile.path)).toEqual(["src/api.ts"]);
    expect(reviewBatchesRun?.unbatchedFilePaths).toEqual(["src/zeta.ts"]);
    expect(Object.keys(reviewBatchesRun?.diffHashByPath ?? {}).sort()).toEqual(["src/api.ts", "src/roles.ts", "src/zeta.ts"]);
    expect(reviewBatchesRun?.isFromCache).toBe(false);

    const storedResponse = storedReviewBatchesResponseSchema.parse((await server.inject({ method: "GET", url: "/api/review-batches" })).json());
    expect(storedResponse.reviewBatchesRun?.sections).toEqual(reviewBatchesRun?.sections);
    expect(storedResponse.reviewBatchesRun?.isFromCache).toBe(true);

    const rerunEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/review-batches" })).body);
    const rerunCompletedEvent = rerunEvents.at(-1);
    expect(rerunCompletedEvent?.type === "completed" && rerunCompletedEvent.reviewBatchesRun.isFromCache).toBe(true);
  });

  it("ends the stream with a failed event when Claude Code is logged out", async () => {
    const server = await createTestServer("not-logged-in");

    const runEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/review-batches" })).body);

    expect(runEvents.at(-1)).toMatchObject({ type: "failed" });
  });
});
