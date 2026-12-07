import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TriagedFile, TriageRunEvent } from "@reviewdesk/shared";
import { ClaudeRunnerError } from "../../claude/ClaudeRunnerError";
import { openRepository } from "../../git/openRepository";
import { readWorkingTreeChanges } from "../../git/readWorkingTreeChanges";
import { loadReviewTierRules } from "../../reviewTierRules/loadReviewTierRules";
import { createFakeClaudeExecutable } from "../../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../../testing/createTemporaryRepository";
import { runTriage } from "./runTriage";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x0d]);

function findTriagedFile(triagedFiles: readonly TriagedFile[], filePath: string) {
  const triagedFile = triagedFiles.find((candidateFile) => candidateFile.path === filePath);
  if (!triagedFile) throw new Error(`${filePath} is missing from the triage result`);
  return triagedFile;
}

describe("runTriage", { timeout: 60_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile(
      ".review-tiers.yml",
      'always_high:\n  - "src/auth/**"\nalways_low:\n  - pnpm-lock.yaml\n',
    );
    await temporaryRepository.writeRepositoryFile("src/auth/session.ts", "export const ttl = 60;\n");
    await temporaryRepository.writeRepositoryFile("src/payments/charge.ts", "export const fee = 1;\n");
    await temporaryRepository.writeRepositoryFile("pnpm-lock.yaml", "lockfileVersion: 9\n");
    await temporaryRepository.commitAll();

    await temporaryRepository.writeRepositoryFile("src/auth/session.ts", "export const ttl = 3600;\n");
    await temporaryRepository.writeRepositoryFile("src/payments/charge.ts", "export const fee = 2;\n");
    await temporaryRepository.writeRepositoryFile("pnpm-lock.yaml", "lockfileVersion: 10\n");
    await temporaryRepository.writeRepositoryFile(".env.local", "API_TOKEN=do-not-send\n");
    await temporaryRepository.writeRepositoryFile("assets/logo.png", PNG_BYTES);
    await temporaryRepository.writeRepositoryFile("src/auth/badge.png", PNG_BYTES);
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  async function runTriageWithFakeClaude(scenario: string, batchCharacterBudget?: number, modelName?: string) {
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const triageRunEvents: TriageRunEvent[] = [];
    const triageRun = await runTriage({
      repositoryRootPath: repository.repositoryRootPath,
      workingTreeChanges: await readWorkingTreeChanges(repository),
      reviewTierRules: await loadReviewTierRules(repository.repositoryRootPath),
      onEvent: (triageRunEvent) => triageRunEvents.push(triageRunEvent),
      claudeExecutable: { ...createFakeClaudeExecutable(scenario), modelName },
      batchCharacterBudget,
    });
    return { triageRun, triageRunEvents };
  }

  it("asks Claude only about text files outside the rules, and applies rule floors", async () => {
    const { triageRun, triageRunEvents } = await runTriageWithFakeClaude("triage");

    expect(findTriagedFile(triageRun.triagedFiles, "src/auth/session.ts")).toMatchObject({
      score: 8,
      scoreSource: "ai",
      isRaisedToRuleFloor: true,
      reason: "Fake reason for src/auth/session.ts",
    });
    expect(findTriagedFile(triageRun.triagedFiles, "src/payments/charge.ts")).toMatchObject({
      score: 6,
      scoreSource: "ai",
      isRaisedToRuleFloor: false,
    });
    expect(findTriagedFile(triageRun.triagedFiles, "pnpm-lock.yaml")).toMatchObject({
      score: 1,
      scoreSource: "always-low-rule",
    });
    expect(findTriagedFile(triageRun.triagedFiles, ".env.local")).toMatchObject({
      score: 8,
      scoreSource: "secret-file",
      category: "security",
    });
    expect(findTriagedFile(triageRun.triagedFiles, "assets/logo.png")).toMatchObject({
      score: null,
      scoreSource: "not-scored",
    });
    expect(findTriagedFile(triageRun.triagedFiles, "src/auth/badge.png")).toMatchObject({
      score: 8,
      scoreSource: "always-high-rule",
    });
    expect(triageRun).toMatchObject({ batchCount: 1, failedBatchCount: 0, cachedFileCount: 0, costUsd: 0.02 });

    expect(triageRun.triagedFiles.map((triagedFile) => triagedFile.score)).toEqual([8, 8, 8, 6, 1, null]);
    expect(triageRunEvents.map((triageRunEvent) => triageRunEvent.type)).toEqual([
      "started",
      "batch-completed",
      "completed",
    ]);
    const startedEvent = triageRunEvents[0];
    expect(startedEvent?.type === "started" && startedEvent.triagedFiles.map((triagedFile) => triagedFile.path)).toEqual([
      ".env.local",
      "src/auth/badge.png",
      "pnpm-lock.yaml",
      "assets/logo.png",
    ]);
  });

  it("answers a second run from the cache, and re-sends only files whose diff changed", async () => {
    const { triageRun: firstTriageRun } = await runTriageWithFakeClaude("triage");

    // "not-json" fails any call, so this run passes only if Claude is never asked.
    const { triageRun: cachedTriageRun } = await runTriageWithFakeClaude("not-json");
    expect(cachedTriageRun).toMatchObject({ batchCount: 0, cachedFileCount: 2, costUsd: 0 });
    expect(cachedTriageRun.triagedFiles).toEqual(firstTriageRun.triagedFiles);

    await temporaryRepository.writeRepositoryFile("src/payments/charge.ts", "export const fee = 3;\n");
    const { triageRun: partlyCachedTriageRun, triageRunEvents } = await runTriageWithFakeClaude("triage");
    expect(partlyCachedTriageRun).toMatchObject({ batchCount: 1, cachedFileCount: 1 });
    const batchCompletedEvent = triageRunEvents.find((triageRunEvent) => triageRunEvent.type === "batch-completed");
    expect(
      batchCompletedEvent?.type === "batch-completed" &&
        batchCompletedEvent.triagedFiles.map((triagedFile) => triagedFile.path),
    ).toEqual(["src/payments/charge.ts"]);
  });

  it("keeps one cache per model, so switching models asks Claude again", async () => {
    await runTriageWithFakeClaude("triage", undefined, "haiku");

    // "not-json" fails any call: another model must miss the cache, the same model must hit it.
    const { triageRun: otherModelRun } = await runTriageWithFakeClaude("not-json", undefined, "sonnet");
    expect(otherModelRun).toMatchObject({ cachedFileCount: 0, failedBatchCount: 1 });
    const { triageRun: defaultModelRun } = await runTriageWithFakeClaude("not-json");
    expect(defaultModelRun).toMatchObject({ cachedFileCount: 0, failedBatchCount: 1 });
    const { triageRun: sameModelRun } = await runTriageWithFakeClaude("not-json", undefined, "haiku");
    expect(sameModelRun).toMatchObject({ batchCount: 0, cachedFileCount: 2 });
  });

  it("gives a file Claude skipped a fallback score, and does not cache it", async () => {
    const { triageRun } = await runTriageWithFakeClaude("triage-skipping-last-file");
    expect(findTriagedFile(triageRun.triagedFiles, "src/payments/charge.ts")).toMatchObject({
      score: 5,
      scoreSource: "missing-from-answer",
      confidence: "low",
    });

    const { triageRun: retriedTriageRun } = await runTriageWithFakeClaude("triage");
    expect(retriedTriageRun).toMatchObject({ batchCount: 1, cachedFileCount: 1 });
    expect(findTriagedFile(retriedTriageRun.triagedFiles, "src/payments/charge.ts").scoreSource).toBe("ai");
  });

  it("marks only the failing batch's files when one batch fails, and keeps the rule floor", async () => {
    await temporaryRepository.writeRepositoryFile("src/broken.ts", "export const isBroken = true;\n");

    // A budget of one character puts every file in its own batch.
    const { triageRun, triageRunEvents } = await runTriageWithFakeClaude("triage-failing-on-broken-file", 1);

    expect(triageRun).toMatchObject({ batchCount: 3, failedBatchCount: 1 });
    expect(findTriagedFile(triageRun.triagedFiles, "src/broken.ts")).toMatchObject({
      score: null,
      scoreSource: "batch-failed",
    });
    expect(findTriagedFile(triageRun.triagedFiles, "src/broken.ts").reason).toContain("even after a retry");
    expect(findTriagedFile(triageRun.triagedFiles, "src/payments/charge.ts").scoreSource).toBe("ai");
    expect(triageRunEvents.filter((triageRunEvent) => triageRunEvent.type === "batch-completed")).toHaveLength(3);
  });

  it("rejects the whole run when Claude Code is logged out", async () => {
    await expect(runTriageWithFakeClaude("not-logged-in")).rejects.toMatchObject({
      constructor: ClaudeRunnerError,
      failureKind: "not-logged-in",
    });
  });
});
