import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { workingTreeChangesResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;
type Server = Awaited<ReturnType<typeof createServer>>;

function readStagingStateByPath(responseBody: unknown) {
  return Object.fromEntries(
    workingTreeChangesResponseSchema
      .parse(responseBody)
      .changedFiles.map((changedFile) => [changedFile.path, `${changedFile.changeKind}:${changedFile.stagingState}`]),
  );
}

async function readChanges(server: Server) {
  return readStagingStateByPath((await server.inject({ method: "GET", url: "/api/changes" })).json());
}

async function postStaging(server: Server, action: "stage" | "unstage", paths: string[]) {
  const stagingResponse = await server.inject({ method: "POST", url: `/api/changes/${action}`, payload: { paths } });
  expect(stagingResponse.statusCode).toBe(200);
  return readStagingStateByPath(stagingResponse.json());
}

describe("staging routes", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  function startServer() {
    return createServer({ repositoryPath: temporaryRepository.repositoryRootPath, logLevel: "silent" });
  }

  it("reports staged, unstaged and partly staged files, and stages and unstages them", async () => {
    await temporaryRepository.writeRepositoryFile("edited.ts", "one\n");
    await temporaryRepository.writeRepositoryFile("partly.ts", "one\n");
    await temporaryRepository.writeRepositoryFile("removed.ts", "one\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("edited.ts", "two\n");
    await temporaryRepository.writeRepositoryFile("partly.ts", "two\n");
    await temporaryRepository.git.add(["partly.ts"]);
    await temporaryRepository.writeRepositoryFile("partly.ts", "three\n");
    await temporaryRepository.git.raw(["rm", "-q", "removed.ts"]);
    await temporaryRepository.writeRepositoryFile("brand-new.ts", "new\n");
    const server = await startServer();

    expect(await readChanges(server)).toEqual({
      "brand-new.ts": "untracked:unstaged",
      "edited.ts": "modified:unstaged",
      "partly.ts": "modified:partially-staged",
      "removed.ts": "deleted:staged",
    });

    expect(await postStaging(server, "stage", ["edited.ts", "partly.ts", "brand-new.ts"])).toEqual({
      "brand-new.ts": "added:staged",
      "edited.ts": "modified:staged",
      "partly.ts": "modified:staged",
      "removed.ts": "deleted:staged",
    });

    expect(await postStaging(server, "unstage", ["brand-new.ts", "removed.ts"])).toEqual({
      "brand-new.ts": "untracked:unstaged",
      "edited.ts": "modified:staged",
      "partly.ts": "modified:staged",
      "removed.ts": "deleted:unstaged",
    });
  });

  it("stages and unstages both sides of a rename", async () => {
    await temporaryRepository.writeRepositoryFile("old-name.ts", "export const value = 1;\n".repeat(20));
    await temporaryRepository.commitAll();
    await temporaryRepository.git.raw(["mv", "old-name.ts", "new-name.ts"]);
    const server = await startServer();
    expect(await readChanges(server)).toEqual({ "new-name.ts": "renamed:staged" });

    expect(await postStaging(server, "unstage", ["new-name.ts"])).toEqual({
      "new-name.ts": "untracked:unstaged",
      "old-name.ts": "deleted:unstaged",
    });
    expect(await postStaging(server, "stage", ["new-name.ts", "old-name.ts"])).toEqual({
      "new-name.ts": "renamed:staged",
    });
  });

  it("takes quick clicks one at a time, re-reading only the files staged", async () => {
    await temporaryRepository.writeRepositoryFile("a.ts", "one\n");
    await temporaryRepository.writeRepositoryFile("[id].ts", "one\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("a.ts", "two\n");
    await temporaryRepository.writeRepositoryFile("[id].ts", "two\n");
    await temporaryRepository.writeRepositoryFile("b.ts", "new\n");
    const server = await startServer();
    await readChanges(server);

    const responses = await Promise.all(
      ["a.ts", "[id].ts", "b.ts"].map((filePath) => server.inject({ method: "POST", url: "/api/changes/stage", payload: { paths: [filePath] } })),
    );
    expect(responses.map((response) => response.statusCode)).toEqual([200, 200, 200]);
    const expected = { "[id].ts": "modified:staged", "a.ts": "modified:staged", "b.ts": "added:staged" };
    expect(readStagingStateByPath(responses[2]?.json())).toEqual(expected);
    expect(await readChanges(server)).toEqual(expected);
  });

  it("works before the first commit", async () => {
    await temporaryRepository.writeRepositoryFile("first.ts", "one\n");
    const server = await startServer();
    expect(await readChanges(server)).toEqual({ "first.ts": "untracked:unstaged" });
    expect(await postStaging(server, "stage", ["first.ts"])).toEqual({ "first.ts": "added:staged" });
    expect(await postStaging(server, "unstage", ["first.ts"])).toEqual({ "first.ts": "untracked:unstaged" });
  });

  it("refuses paths that are not listed as changed", async () => {
    await temporaryRepository.writeRepositoryFile("first.ts", "one\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("first.ts", "two\n");
    const server = await startServer();
    await readChanges(server);

    for (const paths of [["--all"], ["other.ts"], []]) {
      const stagingResponse = await server.inject({ method: "POST", url: "/api/changes/stage", payload: { paths } });
      expect(stagingResponse.statusCode).toBe(400);
    }
    expect(await readChanges(server)).toEqual({ "first.ts": "modified:unstaged" });
  });
});
