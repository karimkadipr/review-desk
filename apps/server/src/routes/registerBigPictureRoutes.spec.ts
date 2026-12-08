import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bigPictureRunEventSchema, settingsResponseSchema, storedBigPictureResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

function parseServerSentEvents(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock) => bigPictureRunEventSchema.parse(JSON.parse(eventBlock.slice("data: ".length))));
}

describe("big picture and settings routes", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.git.raw(["checkout", "-b", "main"]);
    await temporaryRepository.writeRepositoryFile("src/untouched.ts", "export const untouched = 1;\n");
    await temporaryRepository.commitAll("Base");
    await temporaryRepository.git.raw(["checkout", "-b", "feature"]);
    await temporaryRepository.writeRepositoryFile("src/save.ts", "export function save() {}\n");
    await temporaryRepository.commitAll("Add save");
    await temporaryRepository.writeRepositoryFile("src/list.ts", "export function list() {}\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  function startServer() {
    return createServer({
      repositoryPath: temporaryRepository.repositoryRootPath,
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("big-picture"),
      agentContextConfigDirectoryPaths: [],
    });
  }

  it("explains the whole branch, corrects steps outside it to unchanged, and serves the stored run until the branch moves", async () => {
    const server = await startServer();
    expect((await server.inject({ method: "GET", url: "/api/big-picture" })).json()).toEqual({ bigPictureRun: null });

    const runEvents = parseServerSentEvents((await server.inject({ method: "POST", url: "/api/big-picture" })).body);
    // What Claude reads streams in between, as it reads it.
    expect(runEvents.map((runEvent) => runEvent.type)).toEqual(["started", "activity", "activity", "activity", "completed"]);
    const completedEvent = runEvents.at(-1);
    if (completedEvent?.type !== "completed") throw new Error("The run did not complete");
    const { bigPictureRun } = completedEvent;

    expect(bigPictureRun.overview.parts.map((part) => part.paths[0])).toEqual(["src/list.ts", "src/save.ts"]);
    expect(bigPictureRun.branchComparison).toMatchObject({ baseBranch: "main", changedFileCount: 2 });
    expect(bigPictureRun.flows[0]?.steps.map((flowStep) => [flowStep.path, flowStep.status, flowStep.isCodeVerified])).toEqual([
      ["src/list.ts", "new", true],
      ["src/save.ts", "new", true],
      ["src/untouched.ts", "unchanged", false],
    ]);

    const storedRun = storedBigPictureResponseSchema.parse((await server.inject({ method: "GET", url: "/api/big-picture" })).json());
    expect(storedRun.bigPictureRun).toMatchObject({ isCurrent: true, isFromCache: true });

    await temporaryRepository.writeRepositoryFile("src/list.ts", "export function list() { return []; }\n");
    const outdatedRun = storedBigPictureResponseSchema.parse((await server.inject({ method: "GET", url: "/api/big-picture" })).json());
    expect(outdatedRun.bigPictureRun).toMatchObject({ isCurrent: false });
  });

  it("saves the base branch and compares with it", async () => {
    const server = await startServer();
    const defaultSettings = settingsResponseSchema.parse((await server.inject({ method: "GET", url: "/api/settings" })).json());
    expect(defaultSettings).toMatchObject({
      savedSettings: { baseBranch: null },
      defaultBaseBranch: "main",
      branchNames: ["feature", "main"],
      branchComparison: { baseBranch: "main", changedFileCount: 2 },
    });

    const savedSettings = settingsResponseSchema.parse(
      (await server.inject({ method: "PUT", url: "/api/settings", payload: { baseBranch: "feature" } })).json(),
    );
    expect(savedSettings.savedSettings).toEqual({ baseBranch: "feature" });
    expect(savedSettings.branchComparison).toMatchObject({ baseBranch: "feature", changedFileCount: 1 });

    const badRequest = await server.inject({ method: "PUT", url: "/api/settings", payload: { baseBranch: "" } });
    expect(badRequest.statusCode).toBe(400);
  });
});
