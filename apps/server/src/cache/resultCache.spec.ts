import { writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { openRepository } from "../git/openRepository";
import { readWorkingTreeChanges } from "../git/readWorkingTreeChanges";
import { createTemporaryRepository } from "../testing/createTemporaryRepository";
import { buildCacheKey } from "./buildCacheKey";
import { readCachedResult } from "./readCachedResult";
import { writeCachedResult } from "./writeCachedResult";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

const scoreSchema = z.object({ score: z.number() });

describe("result cache", { timeout: 20_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  it("reads back what was written under the same key", async () => {
    const cacheKey = buildCacheKey({ featureName: "triage", promptVersion: "1", inputHash: "abc" });

    await writeCachedResult(temporaryRepository.repositoryRootPath, cacheKey, { score: 7 });

    expect(await readCachedResult(temporaryRepository.repositoryRootPath, cacheKey, scoreSchema)).toEqual({ score: 7 });
  });

  it("keeps the pre-model key when no model is chosen, so existing entries still hit", () => {
    const baseKeyInput = { featureName: "triage", promptVersion: "1", inputHash: "abc" };
    expect(buildCacheKey({ ...baseKeyInput, modelName: undefined })).toBe(buildCacheKey(baseKeyInput));
  });

  it("changes the key when the feature, prompt version, input or model changes", () => {
    const baseKeyInput = { featureName: "triage", promptVersion: "1", inputHash: "abc" };
    const baseKey = buildCacheKey(baseKeyInput);

    expect(buildCacheKey({ ...baseKeyInput, featureName: "learn" })).not.toBe(baseKey);
    expect(buildCacheKey({ ...baseKeyInput, promptVersion: "2" })).not.toBe(baseKey);
    expect(buildCacheKey({ ...baseKeyInput, inputHash: "abd" })).not.toBe(baseKey);
    expect(buildCacheKey({ ...baseKeyInput, modelName: "sonnet" })).not.toBe(baseKey);
    expect(buildCacheKey({ ...baseKeyInput, modelName: "sonnet" })).not.toBe(buildCacheKey({ ...baseKeyInput, modelName: "haiku" }));
    expect(buildCacheKey(baseKeyInput)).toBe(baseKey);
  });

  it("treats a missing, corrupt or wrongly shaped entry as a miss", async () => {
    const repositoryRootPath = temporaryRepository.repositoryRootPath;
    const corruptKey = buildCacheKey({ featureName: "triage", promptVersion: "1", inputHash: "corrupt" });
    const oldShapeKey = buildCacheKey({ featureName: "triage", promptVersion: "1", inputHash: "old-shape" });
    await writeCachedResult(repositoryRootPath, oldShapeKey, { points: 7 });
    await writeFile(path.join(repositoryRootPath, ".reviewdesk", "cache", `${corruptKey}.json`), "{ not json");

    expect(await readCachedResult(repositoryRootPath, "triage-missing", scoreSchema)).toBeUndefined();
    expect(await readCachedResult(repositoryRootPath, corruptKey, scoreSchema)).toBeUndefined();
    expect(await readCachedResult(repositoryRootPath, oldShapeKey, scoreSchema)).toBeUndefined();
  });

  it("keeps the .reviewdesk folder out of Git without touching the repository's .gitignore", async () => {
    await temporaryRepository.writeRepositoryFile("src/a.ts", "1\n");
    await temporaryRepository.commitAll();

    await writeCachedResult(temporaryRepository.repositoryRootPath, "triage-key", { score: 1 });

    const workingTreeChanges = await readWorkingTreeChanges(
      await openRepository(temporaryRepository.repositoryRootPath),
    );
    expect(workingTreeChanges).toEqual([]);
  });
});
