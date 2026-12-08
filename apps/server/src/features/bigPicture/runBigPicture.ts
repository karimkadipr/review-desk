import { readSessionBranchName } from "../agentContext/keepBranchRecords";
import { z } from "zod";
import { bigPictureAnswerSchema, bigPictureRunResponseSchema } from "@reviewdesk/shared";
import type { BigPictureRunEvent, BigPictureRunResponse } from "@reviewdesk/shared";
import { createSnippetChecker } from "../../branch/createSnippetChecker";
import { describeBranchComparison } from "../../branch/describeBranchComparison";
import type { BranchSnapshot } from "../../branch/readBranchSnapshot";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { readLatestResult, writeLatestResult } from "../../cache/latestResult";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { buildBigPicturePrompt } from "../../claude/prompts/bigPicture/buildBigPicturePrompt";
import { BIG_PICTURE_FEATURE_NAME, BIG_PICTURE_PROMPT_VERSION } from "../../claude/prompts/bigPicture/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import type { OpenedRepository } from "../../git/types";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTierRules } from "../../reviewTierRules/types";
import { readClaudeTranscripts } from "../decisions/readClaudeTranscripts";
import { selectDecisionDiffFiles } from "../decisions/selectDecisionDiffFiles";
import { checkFlowSteps } from "./checkFlowSteps";
import { BIG_PICTURE_CALL_TIMEOUT_MILLISECONDS, BIG_PICTURE_MAXIMUM_COST_USD } from "./constants";

type BigPictureRunInput = {
  repository: OpenedRepository;
  branchSnapshot: BranchSnapshot;
  reviewTierRules: ReviewTierRules;
  claudeConfigDirectoryPaths: readonly string[];
  claudeExecutable?: ClaudeExecutable;
};

const storedBigPictureRunSchema = bigPictureRunResponseSchema.extend({ cacheKey: z.string() });

async function prepareBigPictureRun({
  repository,
  branchSnapshot,
  reviewTierRules,
  claudeConfigDirectoryPaths,
  claudeExecutable,
}: BigPictureRunInput) {
  const { repositoryRootPath } = repository;
  const { branchComparison, branchChanges, branchStartedAt } = branchSnapshot;
  const claudeTranscripts = await readClaudeTranscripts({
    claudeConfigDirectoryPaths,
    repositoryRootPath,
    branchName: readSessionBranchName(repository),
    messagesSince: branchStartedAt,
  });
  const { diffFiles, listedOnlyFiles } = selectDecisionDiffFiles(branchChanges, createReviewTierMatcher(reviewTierRules));
  const prompt = buildBigPicturePrompt({
    comparisonDescription: describeBranchComparison(branchComparison),
    commits: branchComparison.commits,
    developerRequests: claudeTranscripts.transcriptMessages
      .filter((transcriptMessage) => transcriptMessage.role === "user")
      .map((transcriptMessage) => transcriptMessage.text),
    diffFiles,
    listedOnlyFiles,
  });
  const cacheKey = buildCacheKey({
    featureName: BIG_PICTURE_FEATURE_NAME,
    promptVersion: BIG_PICTURE_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  return { prompt, cacheKey };
}

// What Overview and Data flow show on load. Never calls Claude.
export async function readStoredBigPicture(bigPictureRunInput: BigPictureRunInput): Promise<BigPictureRunResponse | null> {
  const { cacheKey } = await prepareBigPictureRun(bigPictureRunInput);
  const latestBigPictureRun = await readLatestResult(
    bigPictureRunInput.repository.repositoryRootPath,
    BIG_PICTURE_FEATURE_NAME,
    bigPictureRunInput.branchSnapshot.branchComparison.currentBranchName,
    storedBigPictureRunSchema,
  );
  if (!latestBigPictureRun) return null;
  const { cacheKey: latestCacheKey, ...bigPictureRun } = latestBigPictureRun;
  return { ...bigPictureRun, isCurrent: latestCacheKey === cacheKey, isFromCache: true };
}

export async function runBigPicture(
  bigPictureRunInput: BigPictureRunInput & { onEvent: (bigPictureRunEvent: BigPictureRunEvent) => void },
): Promise<BigPictureRunResponse> {
  const startedAt = Date.now();
  const { repository, branchSnapshot, claudeExecutable, onEvent } = bigPictureRunInput;
  const { repositoryRootPath } = repository;
  const { prompt, cacheKey } = await prepareBigPictureRun(bigPictureRunInput);
  onEvent({
    type: "started",
    changedFileCount: branchSnapshot.branchChanges.length,
    commitCount: branchSnapshot.branchComparison.commits.length,
  });

  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, bigPictureAnswerSchema);
  let bigPictureAnswer = cachedAnswer;
  let costUsd = 0;
  if (bigPictureAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: bigPictureAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: BIG_PICTURE_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
      codeReadingLimits: { maximumCostUsd: BIG_PICTURE_MAXIMUM_COST_USD },
      onActivity: (message) => onEvent({ type: "activity", message }),
    });
    bigPictureAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, bigPictureAnswer);
  }

  const diffTextByPath = new Map(
    branchSnapshot.branchChanges.flatMap((branchChange) =>
      branchChange.diffText === null ? [] : [[branchChange.path, branchChange.diffText] as const],
    ),
  );
  const isCodeFound = await createSnippetChecker(
    repositoryRootPath,
    bigPictureAnswer.flows.flatMap((flow) => flow.steps.map((flowStep) => flowStep.path)),
    diffTextByPath,
  );

  const bigPictureRun: BigPictureRunResponse = {
    overview: bigPictureAnswer.overview,
    flows: checkFlowSteps({ flows: bigPictureAnswer.flows, branchChanges: branchSnapshot.branchChanges, isCodeFound }),
    branchComparison: branchSnapshot.branchComparison,
    isFromCache: cachedAnswer !== undefined,
    isCurrent: true,
    generatedAt: new Date().toISOString(),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  await writeLatestResult(repositoryRootPath, BIG_PICTURE_FEATURE_NAME, { ...bigPictureRun, cacheKey });
  onEvent({ type: "completed", bigPictureRun });
  return bigPictureRun;
}
