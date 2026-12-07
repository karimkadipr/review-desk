import { unlink } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  fileDiffResponseSchema,
  learnRunEventSchema,
  triageRunEventSchema,
  workingTreeChangesResponseSchema,
} from "@reviewdesk/shared";
import { MAXIMUM_FILES_PER_BATCH } from "../batching/constants";
import { createServer } from "../createServer";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);

const LARGE_CHANGE_FILE_COUNT = 500;

function readServerSentEventData(responseBody: string) {
  return responseBody
    .split("\n\n")
    .filter((eventBlock) => eventBlock.startsWith("data: "))
    .map((eventBlock): unknown => JSON.parse(eventBlock.slice("data: ".length)));
}

// PLAN.md section 9: each of these working trees must go through every route without an error.
describe("edge-case working trees, end to end", { timeout: 60_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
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

  async function readChangedFiles(server: Awaited<ReturnType<typeof createTestServer>>) {
    const changesResponse = await server.inject({ method: "GET", url: "/api/changes" });
    expect(changesResponse.statusCode).toBe(200);
    return workingTreeChangesResponseSchema.parse(changesResponse.json());
  }

  async function readFileDiff(server: Awaited<ReturnType<typeof createTestServer>>, filePath: string) {
    const fileDiffResponse = await server.inject({ method: "GET", url: "/api/changes/file-diff", query: { path: filePath } });
    expect(fileDiffResponse.statusCode).toBe(200);
    return fileDiffResponseSchema.parse(fileDiffResponse.json());
  }

  async function postTriage(server: Awaited<ReturnType<typeof createTestServer>>) {
    const triageResponse = await server.inject({ method: "POST", url: "/api/triage" });
    expect(triageResponse.statusCode).toBe(200);
    const triageRunEvents = readServerSentEventData(triageResponse.body).map((eventData) =>
      triageRunEventSchema.parse(eventData),
    );
    const completedEvent = triageRunEvents.at(-1);
    if (completedEvent?.type !== "completed") throw new Error(`Triage did not complete: ${triageResponse.body}`);
    return { triageRunEvents, triageRun: completedEvent.triageRun };
  }

  // Learn needs the fake's "learn" answers, so it gets its own server over the same repository.
  async function postLearn() {
    const learnServer = await createTestServer("learn");
    const learnResponse = await learnServer.inject({ method: "POST", url: "/api/learn" });
    expect(learnResponse.statusCode).toBe(200);
    const learnRunEvents = readServerSentEventData(learnResponse.body).map((eventData) =>
      learnRunEventSchema.parse(eventData),
    );
    const completedEvent = learnRunEvents.at(-1);
    if (completedEvent?.type !== "completed") throw new Error(`Learn did not complete: ${learnResponse.body}`);
    return { learnRunEvents, learnRun: completedEvent.learnRun };
  }

  it("finishes Triage and Learn with zero batches on a clean working tree", async () => {
    await temporaryRepository.writeRepositoryFile("readme.md", "hello\n");
    await temporaryRepository.commitAll();
    const server = await createTestServer("triage");

    expect((await readChangedFiles(server)).changedFiles).toEqual([]);
    const { triageRunEvents, triageRun } = await postTriage(server);
    expect(triageRunEvents.map((triageRunEvent) => triageRunEvent.type)).toEqual(["started", "completed"]);
    expect(triageRun).toMatchObject({ triagedFiles: [], batchCount: 0, failedBatchCount: 0, costUsd: 0 });
    const { learnRunEvents, learnRun } = await postLearn();
    expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toEqual(["started", "completed"]);
    expect(learnRun).toMatchObject({ learnItems: [], batchCount: 0, sentFileCount: 0, costUsd: 0 });
  });

  it("handles a freshly initialised repository with no commits and no files", async () => {
    const server = await createTestServer("triage");

    const changedFilesResponse = await readChangedFiles(server);
    expect(changedFilesResponse).toMatchObject({ hasCommits: false, changedFiles: [] });
    expect(changedFilesResponse.branchName).not.toBe("");
    expect((await postTriage(server)).triageRun.batchCount).toBe(0);
    expect((await postLearn()).learnRun.batchCount).toBe(0);
  });

  it("reads staged and untracked files in a repository with no commits yet", async () => {
    await temporaryRepository.writeRepositoryFile("src/staged.ts", "export const isStaged = true;\n");
    await temporaryRepository.writeRepositoryFile("assets/staged.png", PNG_BYTES);
    await temporaryRepository.git.add(["src/staged.ts", "assets/staged.png"]);
    // Staged, then edited again: the diff against the empty tree must show the working-tree text.
    await temporaryRepository.writeRepositoryFile("src/staged.ts", "export const isStaged = 'edited';\n");
    await temporaryRepository.writeRepositoryFile("src/untracked.ts", "export const isUntracked = true;\n");
    const server = await createTestServer("triage");

    const { hasCommits, changedFiles } = await readChangedFiles(server);
    expect(hasCommits).toBe(false);
    expect(changedFiles.map((changedFile) => [changedFile.path, changedFile.changeKind, changedFile.diffKind])).toEqual([
      ["assets/staged.png", "added", "binary"],
      ["src/staged.ts", "added", "text"],
      ["src/untracked.ts", "untracked", "text"],
    ]);
    expect((await readFileDiff(server, "src/staged.ts")).diffText).toContain("+export const isStaged = 'edited';");
    expect((await readFileDiff(server, "src/untracked.ts")).diffText).toContain("+export const isUntracked = true;");
    expect((await readFileDiff(server, "assets/staged.png")).diffText).toBeNull();

    const { triageRun } = await postTriage(server);
    expect(triageRun.triagedFiles.map((triagedFile) => [triagedFile.path, triagedFile.scoreSource])).toEqual(
      expect.arrayContaining([
        ["src/staged.ts", "ai"],
        ["src/untracked.ts", "ai"],
        ["assets/staged.png", "not-scored"],
      ]),
    );
    const { learnRun } = await postLearn();
    expect(learnRun.sentFileCount).toBe(2);
    expect(learnRun.learnItems.map((learnItem) => learnItem.title)).toEqual(
      expect.arrayContaining(["Topic in src/staged.ts", "Topic in src/untracked.ts"]),
    );
  });

  it("handles a rename with edits, a deleted file, binary files and an empty new file", async () => {
    const renamedFileLines = Array.from({ length: 20 }, (_unused, lineIndex) => `export const line${lineIndex} = ${lineIndex};`);
    await temporaryRepository.writeRepositoryFile("src/oldName.ts", `${renamedFileLines.join("\n")}\n`);
    await temporaryRepository.writeRepositoryFile("src/obsolete.ts", "export const isObsolete = true;\n");
    await temporaryRepository.writeRepositoryFile("assets/logo.png", PNG_BYTES);
    await temporaryRepository.commitAll();

    await temporaryRepository.git.mv("src/oldName.ts", "src/newName.ts");
    // One edit staged with the rename, one left unstaged: both must show in the one combined diff.
    await temporaryRepository.writeRepositoryFile("src/newName.ts", `${["export const staged = 1;", ...renamedFileLines].join("\n")}\n`);
    await temporaryRepository.git.add("src/newName.ts");
    await temporaryRepository.writeRepositoryFile(
      "src/newName.ts",
      `${["export const staged = 1;", ...renamedFileLines, "export const unstaged = 2;"].join("\n")}\n`,
    );
    await unlink(path.join(temporaryRepository.repositoryRootPath, "src/obsolete.ts"));
    await temporaryRepository.writeRepositoryFile("assets/logo.png", Buffer.concat([PNG_BYTES, Buffer.from([1])]));
    await temporaryRepository.writeRepositoryFile("assets/icon.png", PNG_BYTES);
    await temporaryRepository.writeRepositoryFile("src/empty.ts", "");
    const server = await createTestServer("triage");

    const { changedFiles } = await readChangedFiles(server);
    expect(
      changedFiles.map((changedFile) => [changedFile.path, changedFile.previousPath, changedFile.changeKind, changedFile.diffKind]),
    ).toEqual([
      ["assets/icon.png", null, "untracked", "binary"],
      ["assets/logo.png", null, "modified", "binary"],
      ["src/empty.ts", null, "untracked", "text"],
      ["src/newName.ts", "src/oldName.ts", "renamed", "text"],
      ["src/obsolete.ts", null, "deleted", "text"],
    ]);
    expect(changedFiles.find((changedFile) => changedFile.path === "src/newName.ts")).toMatchObject({
      additions: 2,
      deletions: 0,
    });

    const renameDiffText = (await readFileDiff(server, "src/newName.ts")).diffText ?? "";
    expect(renameDiffText).toMatch(/^diff --git a\/src\/oldName\.ts b\/src\/newName\.ts\n/);
    expect(renameDiffText).toContain("rename from src/oldName.ts");
    expect(renameDiffText).toContain("+export const staged = 1;");
    expect(renameDiffText).toContain("+export const unstaged = 2;");
    expect((await readFileDiff(server, "src/obsolete.ts")).diffText).toContain("-export const isObsolete = true;");
    expect((await readFileDiff(server, "assets/logo.png")).diffText).toBeNull();
    expect((await readFileDiff(server, "src/empty.ts")).diffText).toContain("new file mode");

    const { triageRun } = await postTriage(server);
    expect(triageRun.failedBatchCount).toBe(0);
    expect(
      Object.fromEntries(triageRun.triagedFiles.map((triagedFile) => [triagedFile.path, triagedFile.scoreSource])),
    ).toEqual({
      "assets/icon.png": "not-scored",
      "assets/logo.png": "not-scored",
      "src/empty.ts": "ai",
      "src/newName.ts": "ai",
      "src/obsolete.ts": "ai",
    });

    const { learnRun } = await postLearn();
    expect(learnRun.failedBatchCount).toBe(0);
    // Binary files are never sent; the rename, the deletion and the empty file are.
    expect(learnRun.sentFileCount).toBe(3);
  });

  it(
    `lists, triages and briefs a ${LARGE_CHANGE_FILE_COUNT}-file change in batches that respect the limits`,
    async () => {
      const fileIndexes = Array.from({ length: LARGE_CHANGE_FILE_COUNT }, (_unused, fileIndex) => fileIndex);
      const trackedFileIndexes = fileIndexes.filter((fileIndex) => fileIndex % 5 !== 0);
      const untrackedFileIndexes = fileIndexes.filter((fileIndex) => fileIndex % 5 === 0);
      // Deep folders make long paths, so the pathspecs of one git call add up to a long command line.
      const buildFilePath = (fileIndex: number) =>
        `packages/feature-${fileIndex % 7}/src/main/some/deeply/nested/module/folder/structure/component-${fileIndex}.ts`;
      await Promise.all(
        trackedFileIndexes.map((fileIndex) =>
          temporaryRepository.writeRepositoryFile(buildFilePath(fileIndex), `export const value${fileIndex} = 0;\n`),
        ),
      );
      await temporaryRepository.commitAll();
      await Promise.all([
        ...trackedFileIndexes.map((fileIndex) =>
          temporaryRepository.writeRepositoryFile(buildFilePath(fileIndex), `export const value${fileIndex} = ${fileIndex};\n`),
        ),
        ...untrackedFileIndexes.map((fileIndex) =>
          temporaryRepository.writeRepositoryFile(buildFilePath(fileIndex), `export const added${fileIndex} = true;\n`),
        ),
      ]);
      const server = await createTestServer("triage");

      const listingStartedAt = Date.now();
      const { changedFiles } = await readChangedFiles(server);
      expect(Date.now() - listingStartedAt).toBeLessThan(15_000);
      expect(changedFiles).toHaveLength(LARGE_CHANGE_FILE_COUNT);
      expect(changedFiles.every((changedFile) => changedFile.diffKind === "text")).toBe(true);
      const spotCheckedFileIndex = trackedFileIndexes.at(-1) ?? 0;
      expect((await readFileDiff(server, buildFilePath(spotCheckedFileIndex))).diffText).toContain(
        `+export const value${spotCheckedFileIndex} = ${spotCheckedFileIndex};`,
      );

      const { triageRunEvents, triageRun } = await postTriage(server);
      const expectedBatchCount = Math.ceil(LARGE_CHANGE_FILE_COUNT / MAXIMUM_FILES_PER_BATCH);
      expect(triageRun).toMatchObject({ batchCount: expectedBatchCount, failedBatchCount: 0 });
      expect(triageRun.triagedFiles).toHaveLength(LARGE_CHANGE_FILE_COUNT);
      expect(triageRun.triagedFiles.every((triagedFile) => triagedFile.scoreSource === "ai")).toBe(true);
      const batchSizes = triageRunEvents.flatMap((triageRunEvent) =>
        triageRunEvent.type === "batch-completed" ? [triageRunEvent.triagedFiles.length] : [],
      );
      expect(batchSizes).toHaveLength(expectedBatchCount);
      expect(Math.max(...batchSizes)).toBeLessThanOrEqual(MAXIMUM_FILES_PER_BATCH);

      // The second run is answered from the per-file cache.
      const { triageRun: cachedTriageRun } = await postTriage(server);
      expect(cachedTriageRun).toMatchObject({ batchCount: 0, cachedFileCount: LARGE_CHANGE_FILE_COUNT });

      const { learnRunEvents, learnRun } = await postLearn();
      expect(learnRun).toMatchObject({
        batchCount: expectedBatchCount,
        failedBatchCount: 0,
        sentFileCount: LARGE_CHANGE_FILE_COUNT,
        mergeFailureMessage: null,
      });
      expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toContain("merging");
    },
    120_000,
  );
});
