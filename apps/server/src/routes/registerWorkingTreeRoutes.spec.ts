import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fileDiffResponseSchema, workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

describe("working tree routes", { timeout: 30_000 }, () => {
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

  it("lists changes without diff text, then serves one file's diff", async () => {
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });

    const changesResponse = await server.inject({ method: "GET", url: "/api/changes" });
    const workingTreeChanges = workingTreeChangesResponseSchema.parse(changesResponse.json());
    expect(workingTreeChanges.repositoryName).toBe(path.basename(temporaryRepository.repositoryRootPath));
    expect(workingTreeChanges.hasCommits).toBe(true);
    expect(workingTreeChanges.changedFiles).toHaveLength(1);
    expect(changesResponse.json().changedFiles[0]).not.toHaveProperty("diffText");

    const fileDiffResponse = await server.inject({
      method: "GET",
      url: "/api/changes/file-diff",
      query: { path: "src/index.ts" },
    });
    expect(fileDiffResponseSchema.parse(fileDiffResponse.json()).diffText).toContain("+export const isChanged = true;");

    const unknownFileResponse = await server.inject({
      method: "GET",
      url: "/api/changes/file-diff",
      query: { path: "src/unchanged.ts" },
    });
    expect(unknownFileResponse.statusCode).toBe(404);
  });

  it("answers 400 with a readable message outside a Git repository", async () => {
    const plainFolderPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-plain-"));
    const server = await createServer({ repositoryPath: plainFolderPath, logLevel: "silent" });

    const changesResponse = await server.inject({ method: "GET", url: "/api/changes" });

    expect(changesResponse.statusCode).toBe(400);
    expect(changesResponse.json().message).toContain("is not inside a Git repository");
    await rm(plainFolderPath, { recursive: true, force: true });
  });
});
