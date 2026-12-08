import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { branchChangesResponseSchema, fileDiffResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

describe("branch diff routes", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile("src/base.ts", "export {};\n");
    await temporaryRepository.commitAll("Base");
    await temporaryRepository.git.raw(["checkout", "-b", "main"]);
    await temporaryRepository.git.raw(["checkout", "-b", "feature"]);
    await temporaryRepository.writeRepositoryFile("src/committed.ts", "export const isCommitted = true;\n");
    await temporaryRepository.commitAll("Add committed");
    await temporaryRepository.writeRepositoryFile("src/base.ts", "export const isUncommitted = true;\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  it("lists the branch's committed and uncommitted files and serves the diff of a committed one", async () => {
    const server = await createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });

    const changesResponse = await server.inject({ method: "GET", url: "/api/branch/changes" });
    const branchChanges = branchChangesResponseSchema.parse(changesResponse.json());
    expect(branchChanges.changedFiles.map((changedFile) => changedFile.path)).toEqual(["src/base.ts", "src/committed.ts"]);
    expect(changesResponse.json().changedFiles[0]).not.toHaveProperty("diffText");

    const fileDiffResponse = await server.inject({ method: "GET", url: "/api/branch/file-diff", query: { path: "src/committed.ts" } });
    expect(fileDiffResponseSchema.parse(fileDiffResponse.json()).diffText).toContain("+export const isCommitted = true;");

    const unchangedFileResponse = await server.inject({ method: "GET", url: "/api/branch/file-diff", query: { path: "src/other.ts" } });
    expect(unchangedFileResponse.statusCode).toBe(404);
  });
});
