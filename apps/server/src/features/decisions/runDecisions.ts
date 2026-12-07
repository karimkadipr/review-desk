import { decisionsAnswerSchema } from "@reviewdesk/shared";
import type {
  DecisionSourceSummary,
  DecisionsRunEvent,
  DecisionsRunResponse,
} from "@reviewdesk/shared";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { buildDecisionsPrompt } from "../../claude/prompts/decisions/buildDecisionsPrompt";
import {
  DECISIONS_FEATURE_NAME,
  DECISIONS_PROMPT_VERSION,
} from "../../claude/prompts/decisions/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import type { OpenedRepository, WorkingTreeChange } from "../../git/types";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTierRules } from "../../reviewTierRules/types";
import { buildDecisions } from "./buildDecisions";
import {
  DECISION_LOG_RELATIVE_PATH,
  DECISIONS_CALL_TIMEOUT_MILLISECONDS,
} from "./constants";
import { readClaudeTranscripts } from "./readClaudeTranscripts";
import { readDecisionLog } from "./readDecisionLog";
import { selectDecisionDiffFiles } from "./selectDecisionDiffFiles";

type RunDecisionsInput = {
  repository: OpenedRepository;
  workingTreeChanges: readonly WorkingTreeChange[];
  reviewTierRules: ReviewTierRules;
  claudeConfigDirectoryPath: string;
  onEvent: (decisionsRunEvent: DecisionsRunEvent) => void;
  claudeExecutable?: ClaudeExecutable;
};

// Transcript messages from before the last commit belong to work that is already committed.
async function readLastCommitTime(repository: OpenedRepository) {
  if (!repository.hasCommits) return null;
  const commitTimeText = (
    await repository.git.raw(["log", "-1", "--format=%cI"])
  ).trim();
  const commitTime = new Date(commitTimeText);
  return Number.isNaN(commitTime.getTime()) ? null : commitTime;
}

export async function runDecisions({
  repository,
  workingTreeChanges,
  reviewTierRules,
  claudeConfigDirectoryPath,
  onEvent,
  claudeExecutable,
}: RunDecisionsInput): Promise<DecisionsRunResponse> {
  const startedAt = Date.now();
  const { repositoryRootPath } = repository;
  const lastCommitTime = await readLastCommitTime(repository);
  const [decisionLog, claudeTranscripts] = await Promise.all([
    readDecisionLog(repositoryRootPath),
    readClaudeTranscripts({
      claudeConfigDirectoryPath,
      repositoryRootPath,
      messagesSince: lastCommitTime,
    }),
  ]);
  const { diffFiles, listedOnlyFiles } = selectDecisionDiffFiles(
    workingTreeChanges,
    createReviewTierMatcher(reviewTierRules),
  );
  const isInferringFromDiff = decisionLog.logEntries.length === 0;

  const sourceSummary: DecisionSourceSummary = {
    decisionLogPath: DECISION_LOG_RELATIVE_PATH,
    logEntryCount: decisionLog.logEntries.length,
    invalidLogLineCount: decisionLog.invalidLineCount,
    transcriptSessionCount: claudeTranscripts.sessionCount,
    transcriptMessageCount: claudeTranscripts.transcriptMessages.length,
    transcriptMessagesSince: lastCommitTime?.toISOString() ?? null,
    sentFileCount: diffFiles.length,
    isInferringFromDiff,
  };
  onEvent({ type: "started", sourceSummary });

  const prompt = buildDecisionsPrompt({
    logEntries: decisionLog.logEntries,
    transcriptMessages: claudeTranscripts.transcriptMessages,
    diffFiles,
    listedOnlyFiles,
    isInferringFromDiff,
  });
  // The prompt holds every source, so it is the cache input: a new transcript message or log line is a new call.
  const cacheKey = buildCacheKey({
    featureName: DECISIONS_FEATURE_NAME,
    promptVersion: DECISIONS_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  const cachedAnswer = await readCachedResult(
    repositoryRootPath,
    cacheKey,
    decisionsAnswerSchema,
  );
  let decisionsAnswer = cachedAnswer;
  let costUsd = 0;
  if (decisionsAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: decisionsAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: DECISIONS_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
    });
    decisionsAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, decisionsAnswer);
  }

  const { decisions, edges, droppedDecisionCount } = buildDecisions({
    decisionsAnswer,
    logEntries: decisionLog.logEntries,
    transcriptMessages: claudeTranscripts.transcriptMessages,
    diffTextByPath: new Map(
      diffFiles.map((diffFile) => [diffFile.path, diffFile.diffText]),
    ),
    isInferringFromDiff,
  });

  const decisionsRun: DecisionsRunResponse = {
    decisions,
    edges,
    sourceSummary,
    droppedDecisionCount,
    isFromCache: cachedAnswer !== undefined,
    diffHashByPath: Object.fromEntries(
      workingTreeChanges.map((workingTreeChange) => [
        workingTreeChange.path,
        workingTreeChange.diffHash,
      ]),
    ),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  onEvent({ type: "completed", decisionsRun });
  return decisionsRun;
}
