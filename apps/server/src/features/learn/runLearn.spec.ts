import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { KnownLearnTopic, LearnRunEvent } from "@reviewdesk/shared";
import { ClaudeRunnerError } from "../../claude/ClaudeRunnerError";
import { openRepository } from "../../git/openRepository";
import { readWorkingTreeChanges } from "../../git/readWorkingTreeChanges";
import { loadReviewTierRules } from "../../reviewTierRules/loadReviewTierRules";
import { createFakeClaudeExecutable } from "../../testing/createFakeClaudeExecutable";
import { createTemporaryRepository } from "../../testing/createTemporaryRepository";
import { runLearn } from "./runLearn";

type TemporaryRepository = Awaited<ReturnType<typeof createTemporaryRepository>>;

type RunLearnOptions = {
  batchCharacterBudget?: number;
  knownLearnTopics?: KnownLearnTopic[];
  modelName?: string;
};

describe("runLearn", { timeout: 60_000 }, () => {
  let temporaryRepository: TemporaryRepository;

  beforeEach(async () => {
    temporaryRepository = await createTemporaryRepository();
    await temporaryRepository.writeRepositoryFile(".review-tiers.yml", 'always_low:\n  - "src/generated/**"\n');
    await temporaryRepository.writeRepositoryFile("package.json", '{\n  "dependencies": {\n    "fastify": "5"\n  }\n}\n');
    await temporaryRepository.writeRepositoryFile("src/db/query.ts", "export const limit = 10;\n");
    await temporaryRepository.writeRepositoryFile("src/api/routes.ts", "export const routes = [];\n");
    await temporaryRepository.writeRepositoryFile("src/generated/client.ts", "export {};\n");
    await temporaryRepository.writeRepositoryFile("pnpm-lock.yaml", "lockfileVersion: 9\n");
    await temporaryRepository.commitAll();

    await temporaryRepository.writeRepositoryFile(
      "package.json",
      '{\n  "dependencies": {\n    "fastify": "5",\n    "zod": "4"\n  }\n}\n',
    );
    await temporaryRepository.writeRepositoryFile("src/db/query.ts", "export const findActive = sql`where deleted_at is null`;\n");
    await temporaryRepository.writeRepositoryFile("src/api/routes.ts", "export const routes = [userRoute];\n");
    await temporaryRepository.writeRepositoryFile("src/generated/client.ts", "export const generated = true;\n");
    await temporaryRepository.writeRepositoryFile("pnpm-lock.yaml", "lockfileVersion: 10\n");
    await temporaryRepository.writeRepositoryFile(".env.local", "API_TOKEN=do-not-send\n");
  });

  afterEach(async () => {
    await temporaryRepository.removeRepository();
  });

  async function runLearnWithFakeClaude(scenario: string, { batchCharacterBudget, knownLearnTopics = [], modelName }: RunLearnOptions = {}) {
    const repository = await openRepository(temporaryRepository.repositoryRootPath);
    const learnRunEvents: LearnRunEvent[] = [];
    const learnRun = await runLearn({
      repositoryRootPath: repository.repositoryRootPath,
      workingTreeChanges: await readWorkingTreeChanges(repository),
      reviewTierRules: await loadReviewTierRules(repository.repositoryRootPath),
      learnSkillLevel: "",
      knownLearnTopics,
      onEvent: (learnRunEvent) => learnRunEvents.push(learnRunEvent),
      claudeExecutable: { ...createFakeClaudeExecutable(scenario), modelName },
      batchCharacterBudget,
    });
    return { learnRun, learnRunEvents };
  }

  it("sends code and manifests but no lockfiles, always_low or secret files, and checks every snippet", async () => {
    const { learnRun, learnRunEvents } = await runLearnWithFakeClaude("learn");

    expect(learnRun.learnItems.map((learnItem) => learnItem.title)).toEqual([
      "Topic in src/api/routes.ts",
      "Topic in src/db/query.ts",
      "Zod schemas",
    ]);
    expect(learnRun.learnItems.every((learnItem) => learnItem.isSnippetInDiff)).toBe(true);
    expect(learnRun.learnItems.find((learnItem) => learnItem.title === "Zod schemas")).toMatchObject({
      kind: "library",
      isNewDependency: true,
      exampleFromDiff: { path: "package.json" },
    });
    expect(learnRun).toMatchObject({ batchCount: 1, failedBatchCount: 0, sentFileCount: 3, costUsd: 0.03 });
    expect(learnRun.diffHashByPath).toHaveProperty(["src/db/query.ts"]);
    // One answered batch and no known topics: no merge call.
    expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toEqual(["started", "batch-completed", "completed"]);
  });

  it("merges repeats across batches, then answers a second run entirely from the cache", async () => {
    // A budget of one character puts every file in its own batch; the manifest rides along in each.
    const { learnRun, learnRunEvents } = await runLearnWithFakeClaude("learn", { batchCharacterBudget: 1 });

    expect(learnRun.batchCount).toBe(2);
    expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toEqual([
      "started",
      "batch-completed",
      "batch-completed",
      "merging",
      "completed",
    ]);
    expect(learnRun.learnItems.filter((learnItem) => learnItem.title === "Zod schemas")).toHaveLength(1);
    expect(learnRun.learnItems).toHaveLength(3);
    expect(learnRun.costUsd).toBeCloseTo(0.07);

    // "not-json" fails any call, so this run passes only if Claude is never asked.
    const { learnRun: cachedLearnRun } = await runLearnWithFakeClaude("not-json", { batchCharacterBudget: 1 });
    expect(cachedLearnRun).toMatchObject({ cachedCallCount: 3, costUsd: 0, failedBatchCount: 0 });
    expect(cachedLearnRun.learnItems).toEqual(learnRun.learnItems);
  });

  it("keeps one cache per model, so switching models asks Claude again", async () => {
    await runLearnWithFakeClaude("learn", { modelName: "haiku" });

    const { learnRun: otherModelRun } = await runLearnWithFakeClaude("not-json", { modelName: "sonnet" });
    expect(otherModelRun).toMatchObject({ cachedCallCount: 0, failedBatchCount: 1 });
    const { learnRun: sameModelRun } = await runLearnWithFakeClaude("not-json", { modelName: "haiku" });
    expect(sameModelRun).toMatchObject({ cachedCallCount: 1, failedBatchCount: 0 });
  });

  it("drops known topics, asking the merge to catch reworded ones", async () => {
    const knownLearnTopics: KnownLearnTopic[] = [{ id: "some-older-id", title: "zod  schemas", kind: "library" }];

    const { learnRun, learnRunEvents } = await runLearnWithFakeClaude("learn", { knownLearnTopics });

    expect(learnRunEvents.map((learnRunEvent) => learnRunEvent.type)).toContain("merging");
    expect(learnRun.learnItems.map((learnItem) => learnItem.title)).not.toContain("Zod schemas");
  });

  it("keeps the batch items, without repeats, when the merge call fails", async () => {
    const { learnRun } = await runLearnWithFakeClaude("learn-merge-failing", { batchCharacterBudget: 1 });

    expect(learnRun.mergeFailureMessage).toContain("even after a retry");
    expect(learnRun.learnItems.map((learnItem) => learnItem.title).sort()).toEqual([
      "Topic in src/api/routes.ts",
      "Topic in src/db/query.ts",
      "Zod schemas",
    ]);
  });

  it("flags a snippet that isn't in the file's diff", async () => {
    const { learnRun } = await runLearnWithFakeClaude("learn-inventing-snippets");

    expect(learnRun.learnItems.find((learnItem) => learnItem.title === "Topic in src/db/query.ts")?.isSnippetInDiff).toBe(false);
    expect(learnRun.learnItems.find((learnItem) => learnItem.title === "Zod schemas")?.isSnippetInDiff).toBe(true);
  });

  it("makes no call when nothing worth sending changed", async () => {
    await temporaryRepository.commitAll();
    await temporaryRepository.writeRepositoryFile("pnpm-lock.yaml", "lockfileVersion: 11\n");

    const { learnRun } = await runLearnWithFakeClaude("not-json");

    expect(learnRun).toMatchObject({ batchCount: 0, learnItems: [], sentFileCount: 0 });
  });

  it("rejects the whole run when Claude Code is logged out", async () => {
    await expect(runLearnWithFakeClaude("not-logged-in")).rejects.toMatchObject({
      constructor: ClaudeRunnerError,
      failureKind: "not-logged-in",
    });
  });
});
