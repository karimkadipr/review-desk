import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { folderListingResponseSchema, repositoryResponseSchema, workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { resolveRequestedFolderPath } from "../repositoryPicker/resolveRequestedFolderPath";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

describe("resolveRequestedFolderPath", () => {
  const homeFolderPath = path.resolve("/home/someone");

  it("strips the quotes Windows adds to a copied path and expands ~", () => {
    expect(resolveRequestedFolderPath(`"${path.resolve("/work/app")}"`, homeFolderPath)).toBe(path.resolve("/work/app"));
    expect(resolveRequestedFolderPath("  ~  ", homeFolderPath)).toBe(homeFolderPath);
    expect(resolveRequestedFolderPath("~/code/app", homeFolderPath)).toBe(path.join(homeFolderPath, "code", "app"));
    expect(resolveRequestedFolderPath("code", homeFolderPath)).toBe(path.join(homeFolderPath, "code"));
  });
});

describe("repository routes", { timeout: 30_000 }, () => {
  let firstRepository: TemporaryRepository;
  let secondRepository: TemporaryRepository;
  let scratchFolderPath: string;
  let recentRepositoriesFilePath: string;

  beforeEach(async () => {
    firstRepository = await createTemporaryRepository();
    await firstRepository.writeRepositoryFile("first.ts", "export const first = 1;\n");
    secondRepository = await createTemporaryRepository();
    await secondRepository.writeRepositoryFile("second.ts", "export const second = 2;\n");
    scratchFolderPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-picker-"));
    recentRepositoriesFilePath = path.join(scratchFolderPath, "user", "recent-repositories.json");
  });

  afterEach(async () => {
    await Promise.all([
      firstRepository.removeRepository(),
      secondRepository.removeRepository(),
      rm(scratchFolderPath, { recursive: true, force: true }),
    ]);
  });

  function startServer() {
    return createServer({
      repositoryPath: firstRepository.repositoryRootPath,
      logLevel: "silent",
      recentRepositoriesFilePath,
    });
  }

  async function readChangedFilePaths(server: Awaited<ReturnType<typeof createServer>>) {
    const changesResponse = await server.inject({ method: "GET", url: "/api/changes" });
    return workingTreeChangesResponseSchema
      .parse(changesResponse.json())
      .changedFiles.map((changedFile) => changedFile.path);
  }

  it("switches every route to the picked repository and remembers it", async () => {
    const server = await startServer();
    const initialResponse = repositoryResponseSchema.parse((await server.inject({ method: "GET", url: "/api/repository" })).json());
    expect(initialResponse.recentRepositoryPaths).toEqual([]);
    expect(await readChangedFilePaths(server)).toEqual(["first.ts"]);

    const switchResponse = await server.inject({
      method: "POST",
      url: "/api/repository",
      payload: { repositoryPath: `"${secondRepository.repositoryRootPath}"` },
    });
    expect(switchResponse.statusCode).toBe(200);
    const switchedRepository = repositoryResponseSchema.parse(switchResponse.json());
    expect(path.basename(switchedRepository.repositoryPath)).toBe(path.basename(secondRepository.repositoryRootPath));
    expect(switchedRepository.recentRepositoryPaths).toEqual([switchedRepository.repositoryPath]);

    expect(await readChangedFilePaths(server)).toEqual(["second.ts"]);
    const healthResponse = (await server.inject({ method: "GET", url: "/api/health" })).json();
    expect(healthResponse.repositoryPath).toBe(switchedRepository.repositoryPath);

    const savedFile = JSON.parse(await readFile(recentRepositoriesFilePath, "utf8"));
    expect(savedFile.recentRepositoryPaths).toEqual([switchedRepository.repositoryPath]);
  });

  it("refuses a folder that is not a repository and keeps the current one", async () => {
    const server = await startServer();
    const switchResponse = await server.inject({
      method: "POST",
      url: "/api/repository",
      payload: { repositoryPath: scratchFolderPath },
    });
    expect(switchResponse.statusCode).toBe(400);
    expect(switchResponse.json().message).toContain("not inside a Git repository");
    expect(await readChangedFilePaths(server)).toEqual(["first.ts"]);

    const missingFolderResponse = await server.inject({
      method: "POST",
      url: "/api/repository",
      payload: { repositoryPath: path.join(scratchFolderPath, "missing") },
    });
    expect(missingFolderResponse.statusCode).toBe(400);
    expect(missingFolderResponse.json().message).toContain("is not an existing folder");

    const emptyRequest = await server.inject({ method: "POST", url: "/api/repository", payload: {} });
    expect(emptyRequest.statusCode).toBe(400);
  });

  it("lists subfolders, marks repositories and hides dot folders", async () => {
    await mkdir(path.join(scratchFolderPath, "plain"));
    await mkdir(path.join(scratchFolderPath, "project", ".git"), { recursive: true });
    await mkdir(path.join(scratchFolderPath, ".hidden"));
    await mkdir(path.join(scratchFolderPath, "node_modules"));
    const server = await startServer();

    const listingResponse = await server.inject({
      method: "GET",
      url: `/api/folders?path=${encodeURIComponent(scratchFolderPath)}`,
    });
    const folderListing = folderListingResponseSchema.parse(listingResponse.json());
    expect(folderListing.isGitRepository).toBe(false);
    expect(folderListing.parentFolderPath).toBe(path.dirname(scratchFolderPath));
    expect(folderListing.subfolders.map(({ name, isGitRepository }) => ({ name, isGitRepository }))).toEqual([
      { name: "plain", isGitRepository: false },
      { name: "project", isGitRepository: true },
    ]);

    const missingResponse = await server.inject({
      method: "GET",
      url: `/api/folders?path=${encodeURIComponent(path.join(scratchFolderPath, "missing"))}`,
    });
    expect(missingResponse.statusCode).toBe(400);
  });

  it("opens the folder browser next to the current repository", async () => {
    const server = await startServer();
    const folderListing = folderListingResponseSchema.parse((await server.inject({ method: "GET", url: "/api/folders" })).json());
    const { repositoryPath } = repositoryResponseSchema.parse((await server.inject({ method: "GET", url: "/api/repository" })).json());
    expect(folderListing.folderPath).toBe(path.dirname(repositoryPath));
  });
});
