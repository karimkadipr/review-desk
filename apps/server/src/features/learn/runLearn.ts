import { learnAnswerSchema } from "@reviewdesk/shared";
import type { KnownLearnTopic, LearnItemAnswer, LearnRunEvent, LearnRunResponse } from "@reviewdesk/shared";
import { DEFAULT_BATCH_CHARACTER_BUDGET } from "../../batching/constants";
import { groupFilesIntoBatches } from "../../batching/groupFilesIntoBatches";
import { truncateDiffText } from "../../batching/truncateDiffText";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { ClaudeRunnerError } from "../../claude/ClaudeRunnerError";
import { RUN_ENDING_FAILURE_KINDS } from "../../claude/constants";
import { buildLearnBatchPrompt, type LearnPromptFile } from "../../claude/prompts/learn/buildLearnBatchPrompt";
import { buildLearnMergePrompt } from "../../claude/prompts/learn/buildLearnMergePrompt";
import {
  LEARN_BATCH_FEATURE_NAME,
  LEARN_MERGE_FEATURE_NAME,
  LEARN_PROMPT_VERSION,
} from "../../claude/prompts/learn/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import type { WorkingTreeChange } from "../../git/types";
import { createReviewTierMatcher } from "../../reviewTierRules/createReviewTierMatcher";
import type { ReviewTierRules } from "../../reviewTierRules/types";
import { buildLearnItems } from "./buildLearnItems";
import {
  LEARN_CALL_TIMEOUT_MILLISECONDS,
  MAXIMUM_MANIFEST_DIFF_CHARACTERS,
  MAXIMUM_TOTAL_MANIFEST_CHARACTERS,
} from "./constants";
import { selectLearnInputFiles, type LearnInputFile } from "./selectLearnInputFiles";

type RunLearnInput = {
  repositoryRootPath: string;
  workingTreeChanges: readonly WorkingTreeChange[];
  reviewTierRules: ReviewTierRules;
  learnSkillLevel: string;
  knownLearnTopics: readonly KnownLearnTopic[];
  onEvent: (learnRunEvent: LearnRunEvent) => void;
  claudeExecutable?: ClaudeExecutable;
  batchCharacterBudget?: number;
};

type CallOutcome =
  | { isFailed: false; learnItemAnswers: LearnItemAnswer[]; costUsd: number; isFromCache: boolean }
  | { isFailed: true; failureMessage: string };

function toPromptFile(learnInputFile: LearnInputFile, maximumDiffCharacters?: number): LearnPromptFile {
  return { ...learnInputFile, ...truncateDiffText(learnInputFile.diffText, maximumDiffCharacters) };
}

export async function runLearn({
  repositoryRootPath,
  workingTreeChanges,
  reviewTierRules,
  learnSkillLevel,
  knownLearnTopics,
  onEvent,
  claudeExecutable,
  batchCharacterBudget = DEFAULT_BATCH_CHARACTER_BUDGET,
}: RunLearnInput): Promise<LearnRunResponse> {
  const startedAt = Date.now();
  const { manifestFiles, otherFiles } = selectLearnInputFiles(workingTreeChanges, createReviewTierMatcher(reviewTierRules));

  // Manifests ride along in every batch up to a total; any past it are sent once, like other files.
  const contextManifestFiles: LearnPromptFile[] = [];
  const overflowManifestFiles: LearnInputFile[] = [];
  let manifestCharacterCount = 0;
  manifestFiles.forEach((manifestFile) => {
    const manifestPromptFile = toPromptFile(manifestFile, MAXIMUM_MANIFEST_DIFF_CHARACTERS);
    if (manifestCharacterCount + manifestPromptFile.diffText.length > MAXIMUM_TOTAL_MANIFEST_CHARACTERS) {
      overflowManifestFiles.push(manifestFile);
      return;
    }
    contextManifestFiles.push(manifestPromptFile);
    manifestCharacterCount += manifestPromptFile.diffText.length;
  });

  const batchedFiles = [...otherFiles, ...overflowManifestFiles].map((learnInputFile) => toPromptFile(learnInputFile));
  const groupedBatches = groupFilesIntoBatches(batchedFiles, {
    batchCharacterBudget: Math.max(1, batchCharacterBudget - manifestCharacterCount),
  });
  // A change to manifests alone still gets one batch, with no other files.
  const batches = groupedBatches.length === 0 && contextManifestFiles.length > 0 ? [[]] : groupedBatches;
  const sentFiles = [...manifestFiles, ...otherFiles];

  onEvent({ type: "started", batchCount: batches.length });

  let completedBatchCount = 0;
  const batchOutcomes = await Promise.all(
    batches.map(async (batchFiles) => {
      const batchOutcome = await callClaudeWithCache({
        prompt: buildLearnBatchPrompt({ promptFiles: batchFiles, manifestFiles: contextManifestFiles, learnSkillLevel }),
        featureName: LEARN_BATCH_FEATURE_NAME,
        repositoryRootPath,
        claudeExecutable,
      });
      completedBatchCount += 1;
      onEvent({
        type: "batch-completed",
        completedBatchCount,
        batchCount: batches.length,
        learnItems: batchOutcome.isFailed ? [] : buildLearnItems(batchOutcome.learnItemAnswers, sentFiles, knownLearnTopics),
      });
      return batchOutcome;
    }),
  );

  const answeredBatches = batchOutcomes.filter((batchOutcome) => !batchOutcome.isFailed);
  const batchItemAnswers = answeredBatches.flatMap((batchOutcome) => batchOutcome.learnItemAnswers);
  const callOutcomes: CallOutcome[] = [...batchOutcomes];

  // One answered batch with no known topics is already final; otherwise one more call merges repeats.
  let finalItemAnswers = batchItemAnswers;
  let mergeFailureMessage: string | null = null;
  const isMergeNeeded = batchItemAnswers.length > 0 && (answeredBatches.length > 1 || knownLearnTopics.length > 0);
  if (isMergeNeeded) {
    onEvent({ type: "merging" });
    const mergeOutcome = await callClaudeWithCache({
      prompt: buildLearnMergePrompt({ learnItemAnswers: batchItemAnswers, knownLearnTopics, learnSkillLevel }),
      featureName: LEARN_MERGE_FEATURE_NAME,
      repositoryRootPath,
      claudeExecutable,
    });
    callOutcomes.push(mergeOutcome);
    if (mergeOutcome.isFailed) {
      mergeFailureMessage = mergeOutcome.failureMessage;
    } else {
      finalItemAnswers = mergeOutcome.learnItemAnswers;
    }
  }

  const learnRun: LearnRunResponse = {
    // Without a merge, buildLearnItems still drops exact repeats and known topics and keeps the first 12.
    learnItems: buildLearnItems(finalItemAnswers, sentFiles, knownLearnTopics),
    batchCount: batches.length,
    failedBatchCount: batchOutcomes.length - answeredBatches.length,
    cachedCallCount: callOutcomes.filter((callOutcome) => !callOutcome.isFailed && callOutcome.isFromCache).length,
    sentFileCount: sentFiles.length,
    mergeFailureMessage,
    diffHashByPath: Object.fromEntries(
      workingTreeChanges.map((workingTreeChange) => [workingTreeChange.path, workingTreeChange.diffHash]),
    ),
    costUsd: callOutcomes.reduce(
      (totalCostUsd, callOutcome) => totalCostUsd + (callOutcome.isFailed ? 0 : callOutcome.costUsd),
      0,
    ),
    durationMilliseconds: Date.now() - startedAt,
  };
  onEvent({ type: "completed", learnRun });
  return learnRun;
}

// The prompt holds everything the answer depends on (diffs, manifests, skill level, known topics), so it is the cache input.
async function callClaudeWithCache({
  prompt,
  featureName,
  repositoryRootPath,
  claudeExecutable,
}: {
  prompt: string;
  featureName: string;
  repositoryRootPath: string;
  claudeExecutable?: ClaudeExecutable;
}): Promise<CallOutcome> {
  const cacheKey = buildCacheKey({
    featureName,
    promptVersion: LEARN_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, learnAnswerSchema);
  if (cachedAnswer !== undefined) {
    return { isFailed: false, learnItemAnswers: cachedAnswer.items, costUsd: 0, isFromCache: true };
  }

  try {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: learnAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: LEARN_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
    });
    await writeCachedResult(repositoryRootPath, cacheKey, claudeRun.response);
    return { isFailed: false, learnItemAnswers: claudeRun.response.items, costUsd: claudeRun.costUsd, isFromCache: false };
  } catch (claudeError) {
    if (claudeError instanceof ClaudeRunnerError && !RUN_ENDING_FAILURE_KINDS.includes(claudeError.failureKind)) {
      return { isFailed: true, failureMessage: claudeError.message };
    }
    throw claudeError;
  }
}
