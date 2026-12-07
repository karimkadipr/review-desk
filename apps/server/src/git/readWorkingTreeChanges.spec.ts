import { mkdtemp, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";
import { NotAGitRepositoryError } from "./NotAGitRepositoryError";
import { openRepository } from "./openRepository";
import { readWorkingTreeChanges } from "./readWorkingTreeChanges";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);

async function readChanges(temporaryRepository: TemporaryRepository) {
  const repository = await openRepository(temporaryRepository.repositoryRootPath);
  return readWorkingTreeChanges(repository);
}

function findChange(changes: Awaited<ReturnType<typeof readChanges>>, filePath: string) {
  const change = changes.find((workingTreeChange) => workingTreeChange.path === filePath);
  if (!change) throw new Error(`No change for ${filePath}; got ${changes.map((other) => other.path).join(", ")}`);
  return change;
}

describe("readWorkingTreeChanges", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  it("returns nothing for a clean working tree", async () => {
    await temporaryRepository.writeRepositoryFile("readme.md", "hello\n");
    await temporaryRepository.commitAll();

    expect(await readChanges(temporaryRepository)).toEqual([]);
  });

  it("reads a repository with no commits yet", async () => {
    await temporaryRepository.writeRepositoryFile("staged.ts", "export const isStaged = true;\n");
    await temporaryRepository.git.add("staged.ts");
    await temporaryRepository.writeRepositoryFile("loose.ts", "one\ntwo");

    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const changes = await readWorkingTreeChanges(repository);

    expect(repository.hasCommits).toBe(false);
    expect(findChange(changes, "staged.ts")).toMatchObject({ changeKind: "added", diffKind: "text", additions: 1 });
    expect(findChange(changes, "loose.ts")).toMatchObject({ changeKind: "untracked", diffKind: "text", additions: 2 });
    expect(findChange(changes, "loose.ts").diffText).toContain("\\ No newline at end of file");
  });

  it("reports staged, unstaged, deleted, renamed and untracked files with their own diffs", async () => {
    await temporaryRepository.writeRepositoryFile("src/service.ts", "line 1\nline 2\nline 3\n");
    await temporaryRepository.writeRepositoryFile("src/obsolete.ts", "gone soon\n");
    await temporaryRepository.writeRepositoryFile("src/oldName.ts", "a\nb\nc\nd\ne\nf\n");
    await temporaryRepository.writeRepositoryFile("app/[id]/page.tsx", "export default 1;\n");
    await temporaryRepository.writeRepositoryFile("app/other.tsx", "untouched\n");
    await temporaryRepository.commitAll();

    await temporaryRepository.writeRepositoryFile("src/service.ts", "line 1\nline 2 changed\nline 3\nline 4\n");
    await unlink(path.join(temporaryRepository.repositoryRootPath, "src/obsolete.ts"));
    await temporaryRepository.git.mv("src/oldName.ts", "src/newName.ts");
    await temporaryRepository.writeRepositoryFile("src/staged.ts", "new\n");
    await temporaryRepository.git.add("src/staged.ts");
    await temporaryRepository.writeRepositoryFile("app/[id]/page.tsx", "export default 2;\n");
    await temporaryRepository.writeRepositoryFile("notes/todo list.md", "- review\n");

    const changes = await readChanges(temporaryRepository);

    expect(changes.map((change) => change.path)).toEqual([
      "app/[id]/page.tsx",
      "notes/todo list.md",
      "src/newName.ts",
      "src/obsolete.ts",
      "src/service.ts",
      "src/staged.ts",
    ]);
    expect(findChange(changes, "src/service.ts")).toMatchObject({ changeKind: "modified", additions: 2, deletions: 1 });
    expect(findChange(changes, "src/obsolete.ts")).toMatchObject({ changeKind: "deleted", deletions: 1 });
    expect(findChange(changes, "src/newName.ts")).toMatchObject({
      changeKind: "renamed",
      previousPath: "src/oldName.ts",
    });
    expect(findChange(changes, "src/staged.ts")).toMatchObject({ changeKind: "added", additions: 1 });
    expect(findChange(changes, "notes/todo list.md")).toMatchObject({ changeKind: "untracked", additions: 1 });

    const bracketedPathDiffText = findChange(changes, "app/[id]/page.tsx").diffText ?? "";
    expect(bracketedPathDiffText).toContain("+export default 2;");
    expect(bracketedPathDiffText).not.toContain("line 2 changed");
    expect(findChange(changes, "src/service.ts").diffText).toMatch(/^diff --git a\/src\/service\.ts b\/src\/service\.ts/);
  });

  it("lists a file removed with git rm --cached once, as a deletion, not also as untracked", async () => {
    await temporaryRepository.writeRepositoryFile("config/local.json", "{}\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.git.raw(["rm", "--cached", "--quiet", "config/local.json"]);

    const changes = await readChanges(temporaryRepository);

    expect(changes.map((change) => [change.path, change.changeKind])).toEqual([["config/local.json", "deleted"]]);
  });

  it("never reads secret files, tracked or untracked", async () => {
    await temporaryRepository.writeRepositoryFile("config/server.key", "OLD-SECRET\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("config/server.key", "NEW-SECRET\n");
    await temporaryRepository.writeRepositoryFile(".env.local", "API_TOKEN=abc\n");

    const changes = await readChanges(temporaryRepository);

    expect(changes.map((change) => [change.path, change.diffKind, change.diffText])).toEqual([
      [".env.local", "excluded", null],
      ["config/server.key", "excluded", null],
    ]);
    expect(changes.every((change) => typeof change.diffHash === "string")).toBe(true);

    await temporaryRepository.writeRepositoryFile("config/server.key", "NEWER-SECRET-VALUE\n");
    const editedChanges = await readChanges(temporaryRepository);
    expect(findChange(editedChanges, "config/server.key").diffHash).not.toBe(findChange(changes, "config/server.key").diffHash);
    expect(findChange(editedChanges, ".env.local").diffHash).toBe(findChange(changes, ".env.local").diffHash);
  });

  it("marks binary files and changes their hash when their bytes change", async () => {
    await temporaryRepository.writeRepositoryFile("logo.png", PNG_BYTES);
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("logo.png", Buffer.concat([PNG_BYTES, Buffer.from([1])]));
    await temporaryRepository.writeRepositoryFile("new-icon.png", PNG_BYTES);

    const firstChanges = await readChanges(temporaryRepository);
    expect(findChange(firstChanges, "logo.png")).toMatchObject({ diffKind: "binary", diffText: null });
    expect(findChange(firstChanges, "new-icon.png")).toMatchObject({ diffKind: "binary", changeKind: "untracked" });

    await temporaryRepository.writeRepositoryFile("logo.png", Buffer.concat([PNG_BYTES, Buffer.from([2])]));
    const secondChanges = await readChanges(temporaryRepository);
    expect(findChange(secondChanges, "logo.png").diffHash).not.toBe(findChange(firstChanges, "logo.png").diffHash);
  });

  it("keeps a file's hash stable until its diff changes", async () => {
    await temporaryRepository.writeRepositoryFile("a.ts", "1\n");
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("a.ts", "2\n");

    const firstHash = findChange(await readChanges(temporaryRepository), "a.ts").diffHash;
    const repeatedHash = findChange(await readChanges(temporaryRepository), "a.ts").diffHash;
    await temporaryRepository.writeRepositoryFile("a.ts", "3\n");
    const changedHash = findChange(await readChanges(temporaryRepository), "a.ts").diffHash;

    expect(firstHash).toMatch(/^[0-9a-f]{64}$/);
    expect(repeatedHash).toBe(firstHash);
    expect(changedHash).not.toBe(firstHash);
  });

  it("splits a change larger than one git call into the right per-file diffs", async () => {
    const fileIndexes = Array.from({ length: 230 }, (_unused, fileIndex) => fileIndex);
    await Promise.all(
      fileIndexes.map((fileIndex) => temporaryRepository.writeRepositoryFile(`many/file-${fileIndex}.ts`, "before\n")),
    );
    await temporaryRepository.commitAll();
    await Promise.all(
      fileIndexes.map((fileIndex) =>
        temporaryRepository.writeRepositoryFile(`many/file-${fileIndex}.ts`, `after ${fileIndex}\n`),
      ),
    );

    const changes = await readChanges(temporaryRepository);

    expect(changes).toHaveLength(230);
    changes.forEach((change) => {
      const fileIndex = change.path.match(/file-(\d+)\.ts$/)?.[1];
      expect(change.diffText).toContain(`+after ${fileIndex}\n`);
    });
  });
});

describe("openRepository", () => {
  it("rejects a folder that is not a Git repository", async () => {
    const plainFolderPath = await mkdtemp(path.join(tmpdir(), "reviewdesk-plain-"));
    await expect(openRepository(plainFolderPath)).rejects.toBeInstanceOf(NotAGitRepositoryError);
    await rm(plainFolderPath, { recursive: true, force: true });
  });
});
