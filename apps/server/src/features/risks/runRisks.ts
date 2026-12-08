import { readSessionBranchName } from "../agentContext/keepBranchRecords";
import { z } from "zod";
import { risksAnswerSchema, risksRunResponseSchema } from "@reviewdesk/shared";
import type { RisksRunEvent, RisksRunResponse } from "@reviewdesk/shared";
import { describeBranchComparison } from "../../branch/describeBranchComparison";
import type { BranchSnapshot } from "../../branch/readBranchSnapshot";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { readLatestResult, writeLatestResult } from "../../cache/latestResult";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { buildRisksPrompt } from "../../claude/prompts/risks/buildRisksPrompt";
import { RISKS_FEATURE_NAME, RISKS_PROMPT_VERSION } from "../../claude/prompts/risks/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import type { OpenedRepository } from "../../git/types";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTierRules } from "../../reviewTierRules/types";
import { readClaudeTranscripts } from "../decisions/readClaudeTranscripts";
import { selectDecisionDiffFiles } from "../decisions/selectDecisionDiffFiles";
import { RISKS_CALL_TIMEOUT_MILLISECONDS, RISKS_MAXIMUM_COST_USD } from "./constants";

type RisksRunInput = {
  repository: OpenedRepository;
  branchSnapshot: BranchSnapshot;
  reviewTierRules: ReviewTierRules;
  claudeConfigDirectoryPaths: readonly string[];
  claudeExecutable?: ClaudeExecutable;
};

const storedRisksRunSchema = risksRunResponseSchema.extend({ cacheKey: z.string() });

async function prepareRisksRun({ repository, branchSnapshot, reviewTierRules, claudeConfigDirectoryPaths, claudeExecutable }: RisksRunInput) {
  const { repositoryRootPath } = repository;
  const { branchComparison, branchChanges, branchStartedAt } = branchSnapshot;
  const claudeTranscripts = await readClaudeTranscripts({
    claudeConfigDirectoryPaths,
    repositoryRootPath,
    branchName: readSessionBranchName(repository),
    messagesSince: branchStartedAt,
  });
  const { diffFiles, listedOnlyFiles } = selectDecisionDiffFiles(branchChanges, createReviewTierMatcher(reviewTierRules));
  const prompt = buildRisksPrompt({
    comparisonDescription: describeBranchComparison(branchComparison),
    commits: branchComparison.commits,
    transcriptMessages: claudeTranscripts.transcriptMessages,
    diffFiles,
    listedOnlyFiles,
  });
  const cacheKey = buildCacheKey({
    featureName: RISKS_FEATURE_NAME,
    promptVersion: RISKS_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  return { prompt, cacheKey, sessionMessageCount: claudeTranscripts.transcriptMessages.length };
}

// What Red flags and Impact show on load. Never calls Claude.
export async function readStoredRisks(risksRunInput: RisksRunInput): Promise<RisksRunResponse | null> {
  const { cacheKey } = await prepareRisksRun(risksRunInput);
  const latestRisksRun = await readLatestResult(
    risksRunInput.repository.repositoryRootPath,
    RISKS_FEATURE_NAME,
    risksRunInput.branchSnapshot.branchComparison.currentBranchName,
    storedRisksRunSchema,
  );
  if (!latestRisksRun) return null;
  const { cacheKey: latestCacheKey, ...risksRun } = latestRisksRun;
  return { ...risksRun, isCurrent: latestCacheKey === cacheKey, isFromCache: true };
}

const VERDICT_ORDER = { missing: 0, partial: 1, done: 2 } as const;
const RISK_ORDER = { high: 0, medium: 1, low: 2 } as const;

export async function runRisks(risksRunInput: RisksRunInput & { onEvent: (risksRunEvent: RisksRunEvent) => void }): Promise<RisksRunResponse> {
  const startedAt = Date.now();
  const { repository, branchSnapshot, claudeExecutable, onEvent } = risksRunInput;
  const { repositoryRootPath } = repository;
  const { prompt, cacheKey, sessionMessageCount } = await prepareRisksRun(risksRunInput);
  onEvent({ type: "started", changedFileCount: branchSnapshot.branchChanges.length, sessionMessageCount });

  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, risksAnswerSchema);
  let risksAnswer = cachedAnswer;
  let costUsd = 0;
  if (risksAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: risksAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: RISKS_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
      codeReadingLimits: { maximumCostUsd: RISKS_MAXIMUM_COST_USD },
      onActivity: (message) => onEvent({ type: "activity", message }),
    });
    risksAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, risksAnswer);
  }

  const risksRun: RisksRunResponse = {
    claims: [...risksAnswer.claims].sort((first, second) => VERDICT_ORDER[first.verdict] - VERDICT_ORDER[second.verdict]),
    impacts: [...risksAnswer.impacts].sort((first, second) => RISK_ORDER[first.risk] - RISK_ORDER[second.risk]),
    branchComparison: branchSnapshot.branchComparison,
    isFromCache: cachedAnswer !== undefined,
    isCurrent: true,
    generatedAt: new Date().toISOString(),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  await writeLatestResult(repositoryRootPath, RISKS_FEATURE_NAME, { ...risksRun, cacheKey });
  onEvent({ type: "completed", risksRun });
  return risksRun;
}
