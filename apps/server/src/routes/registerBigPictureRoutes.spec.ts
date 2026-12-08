import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  bigPictureRunEventSchema,
  flowDetailsRunEventSchema,
  settingsResponseSchema,
  storedBigPictureResponseSchema,
  storedFlowDetailsResponseSchema,
} from "@reviewdesk/shared";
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

  it("details one flow on demand, checks it against the files, and marks it out of date when a file changes", async () => {
    const server = await startServer();
    const beforeDataFlow = await server.inject({ method: "POST", url: "/api/big-picture/flow-details?flowId=save" });
    expect(beforeDataFlow.statusCode).toBe(404);

    await server.inject({ method: "POST", url: "/api/big-picture" });
    expect(storedFlowDetailsResponseSchema.parse((await server.inject({ method: "GET", url: "/api/big-picture/flow-details" })).json())).toEqual({
      flowDetailsByFlowId: {},
    });

    const runEvents = (await server.inject({ method: "POST", url: "/api/big-picture/flow-details?flowId=save" })).body
      .split("\n\n")
      .filter((eventBlock) => eventBlock.startsWith("data: "))
      .map((eventBlock) => flowDetailsRunEventSchema.parse(JSON.parse(eventBlock.slice("data: ".length))));
    const completedEvent = runEvents.at(-1);
    if (completedEvent?.type !== "completed") throw new Error(`The run did not complete: ${JSON.stringify(runEvents.at(-1))}`);
    // One per step of the flow, even though Claude answered one short; symbols located and call code checked.
    expect(
      completedEvent.flowDetailsRun.steps.map((stepDetail) => [stepDetail.symbol, stepDetail.symbolLine, stepDetail.calls[0]?.isCodeVerified]),
    ).toEqual([
      ["list", 1, true],
      ["save", 1, false],
      ["", null, undefined],
    ]);

    const storedDetails = storedFlowDetailsResponseSchema.parse(
      (await server.inject({ method: "GET", url: "/api/big-picture/flow-details" })).json(),
    );
    expect(storedDetails.flowDetailsByFlowId.save).toMatchObject({ isCurrent: true, isFromCache: true });

    // A file the flow only passes through still counts: the details are about it too.
    await temporaryRepository.writeRepositoryFile("src/untouched.ts", "export const untouched = 2;\n");
    const outdatedDetails = storedFlowDetailsResponseSchema.parse(
      (await server.inject({ method: "GET", url: "/api/big-picture/flow-details" })).json(),
    );
    expect(outdatedDetails.flowDetailsByFlowId.save).toMatchObject({ isCurrent: false });
  });

  it("reads a whole file of the repository, but never one outside it, a secret or a binary", async () => {
    await temporaryRepository.writeRepositoryFile(".env", "TOKEN=secret\n");
    await temporaryRepository.writeRepositoryFile("image.bin", "a\0b");
    const server = await startServer();
    const readFile = (filePath: string) => server.inject({ method: "GET", url: `/api/file?path=${encodeURIComponent(filePath)}` });

    expect((await readFile("src/untouched.ts")).json()).toEqual({ path: "src/untouched.ts", text: "export const untouched = 1;\n" });
    expect((await readFile("../outside.ts")).statusCode).toBe(400);
    expect((await readFile(".env")).statusCode).toBe(400);
    expect((await readFile("image.bin")).statusCode).toBe(400);
    expect((await readFile("src/missing.ts")).statusCode).toBe(404);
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
