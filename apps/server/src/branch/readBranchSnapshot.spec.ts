import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openRepository } from "../git/openRepository";
import { writeSettings as writeSettingsFile } from "../settings/settingsFile";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";
import { findDefaultBaseBranch, listBranchNames, readBranchSnapshot } from "./readBranchSnapshot";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

describe("readBranchSnapshot", { timeout: 30_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  // main has a.ts; feature adds b.ts and c.ts in two commits, then edits a.ts without committing.
  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.git.raw(["checkout", "-b", "main"]);
    await temporaryRepository.writeRepositoryFile("src/a.ts", "export const a = 1;\n");
    await temporaryRepository.commitAll("Base");
    await temporaryRepository.git.raw(["checkout", "-b", "feature"]);
    await temporaryRepository.writeRepositoryFile("src/b.ts", "export const b = 1;\n");
    await temporaryRepository.commitAll("Add b");
    await temporaryRepository.writeRepositoryFile("src/c.ts", "export const c = 1;\n");
    await temporaryRepository.commitAll("Add c");
    await temporaryRepository.writeRepositoryFile("src/a.ts", "export const a = 2;\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  async function writeSettings(settings: { baseBranch: string }) {
    await writeSettingsFile(temporaryRepository.repositoryRootPath, settings);
  }

  it("covers every commit since the branch left main, plus uncommitted work", async () => {
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const branchSnapshot = await readBranchSnapshot(repository);
    expect(branchSnapshot.branchChanges.map((branchChange) => branchChange.path)).toEqual(["src/a.ts", "src/b.ts", "src/c.ts"]);
    expect(branchSnapshot.branchComparison).toMatchObject({
      currentBranchName: "feature",
      baseBranch: "main",
      baseRef: "main",
      isBaseBranchFromSettings: false,
      changedFileCount: 3,
      note: null,
    });
    expect(branchSnapshot.branchComparison.commits.map((commit) => commit.subject)).toEqual(["Add c", "Add b"]);
    expect(branchSnapshot.branchStartedAt).toBeInstanceOf(Date);
  });

  it("prefers staging over main when both exist, and a saved choice over both", async () => {
    await temporaryRepository.git.raw(["branch", "staging", "main"]);
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    expect(await findDefaultBaseBranch(repository)).toBe("staging");
    expect(await listBranchNames(repository)).toEqual(["feature", "main", "staging"]);

    await temporaryRepository.git.raw(["branch", "release", "feature~1"]);
    await writeSettings({ baseBranch: "release" });
    const branchSnapshot = await readBranchSnapshot(repository);
    expect(branchSnapshot.branchComparison).toMatchObject({ baseBranch: "release", isBaseBranchFromSettings: true });
    expect(branchSnapshot.branchChanges.map((branchChange) => branchChange.path)).toEqual(["src/a.ts", "src/c.ts"]);
  });

  it("falls back to uncommitted changes, and says why, when the saved base branch doesn't exist", async () => {
    await writeSettings({ baseBranch: "no-such-branch" });
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const branchSnapshot = await readBranchSnapshot(repository);
    expect(branchSnapshot.branchChanges.map((branchChange) => branchChange.path)).toEqual(["src/a.ts"]);
    expect(branchSnapshot.branchComparison.note).toContain('"no-such-branch" wasn\'t found');
    expect(branchSnapshot.branchStartedAt).toBeNull();
  });

  it("compares with the next usual base when the automatic one already contains the whole branch", async () => {
    // feature was merged into staging; main doesn't have it yet.
    await temporaryRepository.git.raw(["branch", "staging", "feature"]);
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const branchSnapshot = await readBranchSnapshot(repository);
    expect(branchSnapshot.branchComparison).toMatchObject({ baseBranch: "main", baseRef: "main", changedFileCount: 3 });
    expect(branchSnapshot.branchComparison.commits.map((commit) => commit.subject)).toEqual(["Add c", "Add b"]);
    expect(branchSnapshot.branchComparison.note).toContain("staging already contains every commit of this branch");
  });

  it("keeps a picked base that already contains the whole branch, and shows the uncommitted work", async () => {
    await temporaryRepository.git.raw(["branch", "staging", "feature"]);
    await writeSettings({ baseBranch: "staging" });
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const branchSnapshot = await readBranchSnapshot(repository);
    expect(branchSnapshot.branchComparison).toMatchObject({ baseBranch: "staging", baseRef: "staging", isBaseBranchFromSettings: true, commits: [] });
    expect(branchSnapshot.branchChanges.map((branchChange) => branchChange.path)).toEqual(["src/a.ts"]);
    expect(branchSnapshot.branchComparison.note).toContain("only the uncommitted changes are shown");
  });

  it("refuses a branch name that Git would read as an option", async () => {
    await writeSettings({ baseBranch: "--output=x" });
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    expect((await readBranchSnapshot(repository)).branchComparison.mergeBaseCommit).toBeNull();
  });
});
