import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EMPTY_REVIEW_STATE, reviewStateSchema, type FileReviewUpdate } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;
type Server = Awaited<ReturnType<typeof createServer>>;

function sendFileReviewUpdate(server: Server, fileReviewUpdate: FileReviewUpdate) {
  return server.inject({ method: "PUT", url: "/api/review-state/file", payload: fileReviewUpdate });
}

async function readReviewState(server: Server) {
  const reviewStateResponse = await server.inject({ method: "GET", url: "/api/review-state" });
  return reviewStateSchema.parse(reviewStateResponse.json());
}

describe("review state routes", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile("src/index.ts", "export {};\n");
    await temporaryRepository.commitAll();
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  it("starts empty, keeps every tick from parallel clicks, and survives a restart", async () => {
    const firstServer = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });
    expect(await readReviewState(firstServer)).toEqual(EMPTY_REVIEW_STATE);

    const fileReviewResponses = await Promise.all([
      sendFileReviewUpdate(firstServer, { path: "src/first.ts", diffHash: "hash-1", isReviewed: true }),
      sendFileReviewUpdate(firstServer, { path: "src/second.ts", diffHash: "hash-2", isReviewed: true }),
      sendFileReviewUpdate(firstServer, { path: ".env", diffHash: null, isReviewed: true }),
    ]);
    expect(fileReviewResponses.map((fileReviewResponse) => fileReviewResponse.statusCode)).toEqual([200, 200, 200]);
    await sendFileReviewUpdate(firstServer, { path: "src/second.ts", diffHash: "hash-2", isReviewed: false });
    await firstServer.close();

    const restartedServer = await createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
    });
    expect(await readReviewState(restartedServer)).toEqual({
      ...EMPTY_REVIEW_STATE,
      reviewedDiffHashByPath: { "src/first.ts": "hash-1", ".env": null },
    });
  });

  it("writes the state file at the repository root even when started in a subfolder", async () => {
    const server = await createServer({
      repositoryPath: path.join(temporaryRepository.repositoryRootPath, "src"),
      logLevel: "silent",
    });

    await sendFileReviewUpdate(server, { path: "src/index.ts", diffHash: "hash-1", isReviewed: true });

    const stateFileText = await readFile(
      path.join(temporaryRepository.repositoryRootPath, ".reviewdesk", "state.json"),
      "utf8",
    );
    expect(JSON.parse(stateFileText)).toEqual({ ...EMPTY_REVIEW_STATE, reviewedDiffHashByPath: { "src/index.ts": "hash-1" } });
  });

  it("saves the skill level and known topics next to the ticks, and reads a state file from before them", async () => {
    await mkdir(path.join(temporaryRepository.repositoryRootPath, ".reviewdesk"), { recursive: true });
    await writeFile(
      path.join(temporaryRepository.repositoryRootPath, ".reviewdesk", "state.json"),
      JSON.stringify({ reviewedDiffHashByPath: { "src/index.ts": "hash-1" } }),
    );
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });
    const knownLearnTopic = { id: "topic-1", title: "Postgres partial indexes", kind: "database" };

    await server.inject({
      method: "PUT",
      url: "/api/review-state/learn-skill-level",
      payload: { learnSkillLevel: "  New to Postgres. " },
    });
    await server.inject({ method: "PUT", url: "/api/review-state/known-learn-topic", payload: { knownLearnTopic, isKnown: true } });
    expect(await readReviewState(server)).toEqual({
      reviewedDiffHashByPath: { "src/index.ts": "hash-1" },
      learnSkillLevel: "New to Postgres.",
      knownLearnTopics: [knownLearnTopic],
      reviewedItemFingerprintByKey: {},
    });

    await server.inject({ method: "PUT", url: "/api/review-state/known-learn-topic", payload: { knownLearnTopic, isKnown: false } });
    expect((await readReviewState(server)).knownLearnTopics).toEqual([]);
  });

  it("marks decisions, flows and other items reviewed with their fingerprint, and unmarks them", async () => {
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });
    const decisionKey = JSON.stringify(["feature", "decision", "use a partial index"]);
    const flowKey = JSON.stringify(["feature", "flow", "saving an order"]);

    await Promise.all([
      server.inject({ method: "PUT", url: "/api/review-state/item", payload: { itemKey: decisionKey, fingerprint: "f1", isReviewed: true } }),
      server.inject({ method: "PUT", url: "/api/review-state/item", payload: { itemKey: flowKey, fingerprint: "", isReviewed: true } }),
    ]);
    expect((await readReviewState(server)).reviewedItemFingerprintByKey).toEqual({ [decisionKey]: "f1", [flowKey]: "" });

    await server.inject({ method: "PUT", url: "/api/review-state/item", payload: { itemKey: flowKey, fingerprint: "", isReviewed: false } });
    expect((await readReviewState(server)).reviewedItemFingerprintByKey).toEqual({ [decisionKey]: "f1" });
  });

  it("answers 400 for a malformed update", async () => {
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });

    const malformedResponse = await server.inject({
      method: "PUT",
      url: "/api/review-state/file",
      payload: { path: "", isReviewed: "yes" },
    });

    expect(malformedResponse.statusCode).toBe(400);
    expect(malformedResponse.json().message).toContain("path");
  });
});
