import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";
import { REVIEWDESK_FOLDER_NAME } from "./constants";
import { readLatestResult, writeLatestResult } from "./latestResult";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

const runSchema = z.object({ branchComparison: z.object({ currentBranchName: z.string() }), summary: z.string() });

function makeRun(branchName: string, summary: string) {
  return { branchComparison: { currentBranchName: branchName }, summary };
}

describe("latest result per branch", { timeout: 20_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  it("keeps each branch's result apart, slashes in names included", async () => {
    const { repositoryRootPath } = temporaryRepository;
    await writeLatestResult(repositoryRootPath, "decisions", makeRun("feature/risk", "risk work"));
    await writeLatestResult(repositoryRootPath, "decisions", makeRun("feature/billing", "billing work"));

    expect(await readLatestResult(repositoryRootPath, "decisions", "feature/risk", runSchema)).toEqual(makeRun("feature/risk", "risk work"));
    expect(await readLatestResult(repositoryRootPath, "decisions", "feature/billing", runSchema)).toEqual(
      makeRun("feature/billing", "billing work"),
    );
    expect(await readLatestResult(repositoryRootPath, "decisions", "main", runSchema)).toBeUndefined();
  });

  it("serves a result saved before results were kept per branch only on its own branch", async () => {
    const { repositoryRootPath } = temporaryRepository;
    const latestFolderPath = path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, "latest");
    await mkdir(latestFolderPath, { recursive: true });
    await writeFile(path.join(latestFolderPath, "decisions.json"), JSON.stringify(makeRun("staging", "old run")));

    expect(await readLatestResult(repositoryRootPath, "decisions", "staging", runSchema)).toEqual(makeRun("staging", "old run"));
    expect(await readLatestResult(repositoryRootPath, "decisions", "other", runSchema)).toBeUndefined();
  });
});
