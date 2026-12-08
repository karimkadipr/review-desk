import { fileTriageSchema, sortTriagedFiles, triageBatchResponseSchema } from "@reviewdesk/shared";
import type { AgentContextResponse, FileAgentContext, FileTriage, TriagedFile, TriageRunEvent, TriageRunResponse } from "@reviewdesk/shared";
import { groupFilesIntoBatches } from "../../batching/groupFilesIntoBatches";
import { truncateDiffText } from "../../batching/truncateDiffText";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { ClaudeRunnerError } from "../../claude/ClaudeRunnerError";
import { buildTriagePrompt } from "../../claude/prompts/triage/buildTriagePrompt";
import { runClaude } from "../../claude/runClaude";
import { RUN_ENDING_FAILURE_KINDS } from "../../claude/constants";
import type { ClaudeExecutable } from "../../claude/types";
import type { WorkingTreeChange } from "../../git/types";
import { ALWAYS_HIGH_SCORE_FLOOR } from "../../reviewTierRules/constants";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTier, ReviewTierRules } from "../../reviewTierRules/types";
import { applyReviewTierFloor } from "./applyReviewTierFloor";
import { buildFileTriageCacheKey } from "./buildFileTriageCacheKey";
import { buildTriagedFileWithoutClaude } from "./buildTriagedFileWithoutClaude";
import { MISSING_FROM_ANSWER_SCORE, TRIAGE_BATCH_TIMEOUT_MILLISECONDS } from "./constants";

type RunTriageInput = {
  repositoryRootPath: string;
  workingTreeChanges: readonly WorkingTreeChange[];
  reviewTierRules: ReviewTierRules;
  // What the coding agent was asked, per file; sessionCount 0 (or none) keeps the diff-only prompt.
  agentContext?: AgentContextResponse;
  // The reviewer's own rules from .reviewdesk/triage-rules.md; empty or absent leaves the prompt as it was.
  triageRulesText?: string;
  onEvent: (triageRunEvent: TriageRunEvent) => void;
  claudeExecutable?: ClaudeExecutable;
  batchCharacterBudget?: number;
};

type ClaudeCandidate = {
  workingTreeChange: WorkingTreeChange & { diffText: string };
  reviewTier: ReviewTier | null;
  cacheKey: string;
  fileAgentContext: FileAgentContext | undefined;
};

type BatchOutcome = {
  triagedFiles: TriagedFile[];
  costUsd: number;
  isFailed: boolean;
};

export async function runTriage({
  repositoryRootPath,
  workingTreeChanges,
  reviewTierRules,
  agentContext,
  triageRulesText = "",
  onEvent,
  claudeExecutable,
  batchCharacterBudget,
}: RunTriageInput): Promise<TriageRunResponse> {
  const startedAt = Date.now();
  const findReviewTier = createReviewTierMatcher(reviewTierRules);
  const hasAgentContext = agentContext !== undefined && agentContext.sessionCount > 0;
  const fileAgentContextByPath = new Map(
    (hasAgentContext ? agentContext.files : []).map((fileAgentContext) => [fileAgentContext.path, fileAgentContext]),
  );
  const triageTask = hasAgentContext ? { taskRequests: agentContext.taskRequests } : undefined;

  const triagedFilesWithoutClaude: TriagedFile[] = [];
  const claudeCandidates: ClaudeCandidate[] = [];
  workingTreeChanges.forEach((workingTreeChange) => {
    const reviewTier = findReviewTier(workingTreeChange);
    const triagedFileWithoutClaude = buildTriagedFileWithoutClaude(workingTreeChange, reviewTier);
    if (triagedFileWithoutClaude !== null) {
      triagedFilesWithoutClaude.push(triagedFileWithoutClaude);
    } else if (workingTreeChange.diffText !== null) {
      const fileAgentContext = fileAgentContextByPath.get(workingTreeChange.path);
      claudeCandidates.push({
        workingTreeChange: { ...workingTreeChange, diffText: workingTreeChange.diffText },
        reviewTier,
        cacheKey: buildFileTriageCacheKey({
          workingTreeChange,
          modelName: claudeExecutable?.modelName,
          fileAgentContext,
          taskRequests: triageTask?.taskRequests,
          triageRulesText,
        }),
        fileAgentContext,
      });
    }
  });

  const cachedFileTriages = await Promise.all(
    claudeCandidates.map((claudeCandidate) =>
      readCachedResult(repositoryRootPath, claudeCandidate.cacheKey, fileTriageSchema),
    ),
  );
  const cachedTriagedFiles: TriagedFile[] = [];
  const uncachedCandidates: ClaudeCandidate[] = [];
  claudeCandidates.forEach((claudeCandidate, candidateIndex) => {
    const cachedFileTriage = cachedFileTriages[candidateIndex];
    if (cachedFileTriage === undefined) {
      uncachedCandidates.push(claudeCandidate);
      return;
    }
    cachedTriagedFiles.push(
      applyReviewTierFloor({
        fileTriage: { ...cachedFileTriage, path: claudeCandidate.workingTreeChange.path },
        diffHash: claudeCandidate.workingTreeChange.diffHash,
        reviewTier: claudeCandidate.reviewTier,
        scoreSource: "ai",
      }),
    );
  });

  const batches = groupFilesIntoBatches(
    uncachedCandidates.map((claudeCandidate) => ({
      ...claudeCandidate,
      path: claudeCandidate.workingTreeChange.path,
      ...truncateDiffText(claudeCandidate.workingTreeChange.diffText),
    })),
    { batchCharacterBudget },
  );
  onEvent({
    type: "started",
    batchCount: batches.length,
    triagedFiles: sortTriagedFiles([...triagedFilesWithoutClaude, ...cachedTriagedFiles]),
  });

  let completedBatchCount = 0;
  const batchOutcomes = await Promise.all(
    batches.map(async (batch): Promise<BatchOutcome> => {
      const batchOutcome = await triageBatch({ batch, triageTask, triageRulesText, repositoryRootPath, claudeExecutable });
      completedBatchCount += 1;
      onEvent({
        type: "batch-completed",
        completedBatchCount,
        batchCount: batches.length,
        triagedFiles: sortTriagedFiles(batchOutcome.triagedFiles),
      });
      return batchOutcome;
    }),
  );

  const triageRun: TriageRunResponse = {
    triagedFiles: sortTriagedFiles([
      ...triagedFilesWithoutClaude,
      ...cachedTriagedFiles,
      ...batchOutcomes.flatMap((batchOutcome) => batchOutcome.triagedFiles),
    ]),
    batchCount: batches.length,
    failedBatchCount: batchOutcomes.filter((batchOutcome) => batchOutcome.isFailed).length,
    cachedFileCount: cachedTriagedFiles.length,
    costUsd: batchOutcomes.reduce((totalCostUsd, batchOutcome) => totalCostUsd + batchOutcome.costUsd, 0),
    durationMilliseconds: Date.now() - startedAt,
  };
  onEvent({ type: "completed", triageRun });
  return triageRun;
}

type BatchFile = ClaudeCandidate & {
  diffText: string;
  isDiffTruncated: boolean;
  originalDiffCharacterCount: number;
};

async function triageBatch({
  batch,
  triageTask,
  triageRulesText,
  repositoryRootPath,
  claudeExecutable,
}: {
  batch: BatchFile[];
  triageTask: Parameters<typeof buildTriagePrompt>[1];
  triageRulesText: string;
  repositoryRootPath: string;
  claudeExecutable?: ClaudeExecutable;
}): Promise<BatchOutcome> {
  const claudeRunOrFailure = await runClaude({
    prompt: buildTriagePrompt(
      batch.map((batchFile) => ({
        ...batchFile.workingTreeChange,
        diffText: batchFile.diffText,
        isDiffTruncated: batchFile.isDiffTruncated,
        originalDiffCharacterCount: batchFile.originalDiffCharacterCount,
        agentContext: batchFile.fileAgentContext,
      })),
      triageTask,
      triageRulesText,
    ),
    responseSchema: triageBatchResponseSchema,
    workingDirectory: repositoryRootPath,
    timeoutMilliseconds: TRIAGE_BATCH_TIMEOUT_MILLISECONDS,
    claudeExecutable,
  }).catch((claudeError: unknown) => {
    if (claudeError instanceof ClaudeRunnerError && !RUN_ENDING_FAILURE_KINDS.includes(claudeError.failureKind)) {
      return claudeError;
    }
    throw claudeError;
  });

  if (claudeRunOrFailure instanceof ClaudeRunnerError) {
    return {
      triagedFiles: batch.map((batchFile) => buildBatchFailedFile(batchFile, claudeRunOrFailure.message)),
      costUsd: 0,
      isFailed: true,
    };
  }
  const claudeRun = claudeRunOrFailure;

  const answeredFileTriages = new Map<string, FileTriage>();
  claudeRun.response.files.forEach((fileTriage) => {
    if (!answeredFileTriages.has(fileTriage.path)) answeredFileTriages.set(fileTriage.path, fileTriage);
  });

  const answeredBatchFiles = batch.filter((batchFile) => answeredFileTriages.has(batchFile.workingTreeChange.path));
  await Promise.all(
    answeredBatchFiles.map((batchFile) =>
      writeCachedResult(
        repositoryRootPath,
        batchFile.cacheKey,
        answeredFileTriages.get(batchFile.workingTreeChange.path),
      ),
    ),
  );

  return {
    triagedFiles: batch.map((batchFile) => {
      const answeredFileTriage = answeredFileTriages.get(batchFile.workingTreeChange.path);
      return applyReviewTierFloor({
        fileTriage: answeredFileTriage ?? buildMissingFromAnswerTriage(batchFile.workingTreeChange.path),
        diffHash: batchFile.workingTreeChange.diffHash,
        reviewTier: batchFile.reviewTier,
        scoreSource: answeredFileTriage ? "ai" : "missing-from-answer",
      });
    }),
    costUsd: claudeRun.costUsd,
    isFailed: false,
  };
}

function buildMissingFromAnswerTriage(filePath: string): FileTriage {
  return {
    path: filePath,
    score: MISSING_FROM_ANSWER_SCORE,
    category: "other",
    reason: "Claude's answer skipped this file. Run triage again to retry it.",
    summary: "",
    watchFor: [],
    confidence: "low",
  };
}

function buildBatchFailedFile(batchFile: BatchFile, failureMessage: string): TriagedFile {
  const isAlwaysHigh = batchFile.reviewTier === "always-high";
  return {
    path: batchFile.workingTreeChange.path,
    diffHash: batchFile.workingTreeChange.diffHash,
    score: isAlwaysHigh ? ALWAYS_HIGH_SCORE_FLOOR : null,
    category: "other",
    reason: `Claude failed on this file's batch. Run triage again to retry it. ${failureMessage}`,
    summary: "",
    watchFor: [],
    confidence: "low",
    scoreSource: "batch-failed",
    isRaisedToRuleFloor: isAlwaysHigh,
  };
}
