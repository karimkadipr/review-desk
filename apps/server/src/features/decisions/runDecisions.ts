import { z } from "zod";
import { decisionsAnswerSchema, decisionsRunResponseSchema } from "@reviewdesk/shared";
import type { DecisionSourceSummary, DecisionsRunEvent, DecisionsRunResponse } from "@reviewdesk/shared";
import type { BranchSnapshot } from "../../branch/readBranchSnapshot";
import { createSnippetChecker } from "../../branch/createSnippetChecker";
import { describeBranchComparison } from "../../branch/describeBranchComparison";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { readLatestResult, writeLatestResult } from "../../cache/latestResult";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { buildDecisionsPrompt } from "../../claude/prompts/decisions/buildDecisionsPrompt";
import { DECISIONS_FEATURE_NAME, DECISIONS_PROMPT_VERSION } from "../../claude/prompts/decisions/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import type { OpenedRepository } from "../../git/types";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTierRules } from "../../reviewTierRules/types";
import { buildDecisions } from "./buildDecisions";
import {
  DECISION_LOG_RELATIVE_PATH,
  DECISIONS_CALL_TIMEOUT_MILLISECONDS,
  DECISIONS_MAXIMUM_COST_USD,
} from "./constants";
import { readClaudeTranscripts } from "./readClaudeTranscripts";
import { readSessionBranchName } from "../agentContext/keepBranchRecords";
import { readDecisionLog } from "./readDecisionLog";
import { selectDecisionDiffFiles } from "./selectDecisionDiffFiles";

type DecisionsRunInput = {
  repository: OpenedRepository;
  branchSnapshot: BranchSnapshot;
  reviewTierRules: ReviewTierRules;
  claudeConfigDirectoryPaths: readonly string[];
  claudeExecutable?: ClaudeExecutable;
};

// Everything a run would send, read once: the stored result for it, if any, can be served without calling Claude.
async function prepareDecisionsRun({
  repository,
  branchSnapshot,
  reviewTierRules,
  claudeConfigDirectoryPaths,
  claudeExecutable,
}: DecisionsRunInput) {
  const { repositoryRootPath } = repository;
  const { branchComparison, branchChanges, branchStartedAt } = branchSnapshot;
  const [decisionLog, claudeTranscripts] = await Promise.all([
    readDecisionLog(repositoryRootPath),
    readClaudeTranscripts({ claudeConfigDirectoryPaths, repositoryRootPath, branchName: readSessionBranchName(repository), messagesSince: branchStartedAt }),
  ]);
  const { diffFiles, listedOnlyFiles } = selectDecisionDiffFiles(branchChanges, createReviewTierMatcher(reviewTierRules));
  const isInferringFromDiff = decisionLog.logEntries.length === 0;

  const sourceSummary: DecisionSourceSummary = {
    decisionLogPath: DECISION_LOG_RELATIVE_PATH,
    logEntryCount: decisionLog.logEntries.length,
    invalidLogLineCount: decisionLog.invalidLineCount,
    transcriptSessionCount: claudeTranscripts.sessionCount,
    transcriptMessageCount: claudeTranscripts.transcriptMessages.length,
    transcriptMessagesSince: branchStartedAt?.toISOString() ?? null,
    commitCount: branchComparison.commits.length,
    sentFileCount: diffFiles.length,
    isInferringFromDiff,
  };
  const prompt = buildDecisionsPrompt({
    comparisonDescription: describeBranchComparison(branchComparison),
    commits: branchComparison.commits,
    logEntries: decisionLog.logEntries,
    transcriptMessages: claudeTranscripts.transcriptMessages,
    diffFiles,
    listedOnlyFiles,
    isInferringFromDiff,
  });
  // The prompt holds every source, so it is the cache input: a new commit, message or log line is a new call.
  const cacheKey = buildCacheKey({
    featureName: DECISIONS_FEATURE_NAME,
    promptVersion: DECISIONS_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  return { decisionLog, claudeTranscripts, isInferringFromDiff, sourceSummary, prompt, cacheKey };
}

// What the tab shows on load: the last result made for the current branch, marked as out of date when the branch
// has moved on since, or null when this branch has none. Never calls Claude.
export async function readStoredDecisions(decisionsRunInput: DecisionsRunInput): Promise<DecisionsRunResponse | null> {
  const { repositoryRootPath } = decisionsRunInput.repository;
  const { cacheKey } = await prepareDecisionsRun(decisionsRunInput);
  const latestDecisionsRun = await readLatestResult(
    repositoryRootPath,
    DECISIONS_FEATURE_NAME,
    decisionsRunInput.branchSnapshot.branchComparison.currentBranchName,
    storedDecisionsRunSchema,
  );
  if (!latestDecisionsRun) return null;
  const { cacheKey: latestCacheKey, ...decisionsRun } = latestDecisionsRun;
  return { ...decisionsRun, isCurrent: latestCacheKey === cacheKey, isFromCache: true };
}

const storedDecisionsRunSchema = decisionsRunResponseSchema.extend({ cacheKey: z.string() });

export async function runDecisions(
  decisionsRunInput: DecisionsRunInput & { onEvent: (decisionsRunEvent: DecisionsRunEvent) => void },
): Promise<DecisionsRunResponse> {
  const startedAt = Date.now();
  const { repository, branchSnapshot, claudeExecutable, onEvent } = decisionsRunInput;
  const { repositoryRootPath } = repository;
  const { decisionLog, claudeTranscripts, isInferringFromDiff, sourceSummary, prompt, cacheKey } =
    await prepareDecisionsRun(decisionsRunInput);
  onEvent({ type: "started", sourceSummary });

  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, decisionsAnswerSchema);
  let decisionsAnswer = cachedAnswer;
  let costUsd = 0;
  const hasNothingToRead =
    sourceSummary.commitCount === 0 && sourceSummary.sentFileCount === 0 && sourceSummary.logEntryCount === 0 &&
    sourceSummary.transcriptMessageCount === 0;
  // With no commit, change, log line or message there is nothing to find decisions in: no call, nothing spent.
  if (decisionsAnswer === undefined && hasNothingToRead) decisionsAnswer = { decisions: [] };
  if (decisionsAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: decisionsAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: DECISIONS_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
      codeReadingLimits: { maximumCostUsd: DECISIONS_MAXIMUM_COST_USD },
      onActivity: (message) => onEvent({ type: "activity", message }),
    });
    decisionsAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, decisionsAnswer);
  }

  const diffTextByPath = new Map(
    branchSnapshot.branchChanges.flatMap((branchChange) =>
      branchChange.diffText === null ? [] : [[branchChange.path, branchChange.diffText] as const],
    ),
  );
  const isProducedSnippetFound = await createSnippetChecker(
    repositoryRootPath,
    decisionsAnswer.decisions.flatMap((decisionAnswer) =>
      decisionAnswer.produced.map((producedArtifact) => producedArtifact.path),
    ),
    diffTextByPath,
  );
  const { decisions, droppedDecisionCount } = buildDecisions({
    decisionsAnswer,
    logEntries: decisionLog.logEntries,
    transcriptMessages: claudeTranscripts.transcriptMessages,
    diffTextByPath,
    isInferringFromDiff,
    isProducedSnippetFound,
  });

  const decisionsRun: DecisionsRunResponse = {
    decisions,
    branchComparison: branchSnapshot.branchComparison,
    sourceSummary,
    droppedDecisionCount,
    isFromCache: cachedAnswer !== undefined || hasNothingToRead,
    isCurrent: true,
    generatedAt: new Date().toISOString(),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  await writeLatestResult(repositoryRootPath, DECISIONS_FEATURE_NAME, { ...decisionsRun, cacheKey });
  onEvent({ type: "completed", decisionsRun });
  return decisionsRun;
}
