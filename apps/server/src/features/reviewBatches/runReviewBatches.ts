import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { reviewBatchesAnswerSchema, reviewBatchesRunResponseSchema } from "@reviewdesk/shared";
import type {
  AgentContextResponse,
  AgentRequest,
  ReviewBatchesAnswer,
  ReviewBatchesRunEvent,
  ReviewBatchesRunResponse,
  ReviewBatchSection,
} from "@reviewdesk/shared";
import { truncateDiffText } from "../../batching/truncateDiffText";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { REVIEWDESK_FOLDER_NAME } from "../../cache/constants";
import { ensureReviewdeskFolder } from "../../cache/ensureReviewdeskFolder";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { writeFileAtomically } from "../../cache/writeFileAtomically";
import {
  buildReviewBatchesPrompt,
  type ReviewBatchesPromptFile,
  type ReviewBatchesPromptRequest,
} from "../../claude/prompts/reviewBatches/buildReviewBatchesPrompt";
import { REVIEW_BATCHES_FEATURE_NAME, REVIEW_BATCHES_PROMPT_VERSION } from "../../claude/prompts/reviewBatches/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import { readRepositoryTextFile } from "../../git/readRepositoryTextFile";
import type { WorkingTreeChange } from "../../git/types";
import { LOCKFILE_FILE_NAMES } from "../learn/constants";
import {
  MAXIMUM_DIFF_CHARACTERS_PER_FILE,
  MAXIMUM_REQUEST_PROMPT_CHARACTERS,
  MAXIMUM_TOTAL_DIFF_CHARACTERS,
  MINIMUM_DIFF_CHARACTERS_PER_FILE,
  REVIEW_BATCHES_CALL_TIMEOUT_MILLISECONDS,
} from "./constants";
import { findImportLinks } from "./findImportLinks";

type ReviewBatchesInput = {
  repositoryRootPath: string;
  branchName: string;
  workingTreeChanges: readonly WorkingTreeChange[];
  agentContext: AgentContextResponse;
  claudeExecutable?: ClaudeExecutable;
  onEvent: (reviewBatchesRunEvent: ReviewBatchesRunEvent) => void;
};

function requestKey(request: AgentRequest) {
  return `${request.timestamp}\0${request.text}`;
}

// Every request behind the change, once each and oldest first, numbered R1, R2… so the answer can point at them.
function numberRequests(agentContext: AgentContextResponse) {
  const requestByKey = new Map<string, AgentRequest>();
  [...agentContext.taskRequests, ...agentContext.files.flatMap((fileAgentContext) => fileAgentContext.requests)].forEach((request) => {
    if (request.text.trim() !== "") requestByKey.set(requestKey(request), request);
  });
  const requests = [...requestByKey.values()].sort((first, second) => first.timestamp.localeCompare(second.timestamp));
  return new Map(requests.map((request, requestIndex) => [requestKey(request), { requestId: `R${requestIndex + 1}`, request }]));
}

function batchesFilePath(repositoryRootPath: string, branchName: string) {
  return path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, "latest", REVIEW_BATCHES_FEATURE_NAME, `${encodeURIComponent(branchName)}.json`);
}

// The last batches made on this branch, whatever the files are now: the web marks which files changed since.
export async function readStoredReviewBatches(repositoryRootPath: string, branchName: string): Promise<ReviewBatchesRunResponse | null> {
  const fileText = await readFile(batchesFilePath(repositoryRootPath, branchName), "utf8").catch(() => undefined);
  if (fileText === undefined) return null;
  try {
    const parsedRun = reviewBatchesRunResponseSchema.safeParse(JSON.parse(fileText));
    return parsedRun.success ? { ...parsedRun.data, isFromCache: true } : null;
  } catch {
    return null;
  }
}

async function storeReviewBatches(repositoryRootPath: string, branchName: string, reviewBatchesRun: ReviewBatchesRunResponse) {
  await ensureReviewdeskFolder(repositoryRootPath);
  const filePath = batchesFilePath(repositoryRootPath, branchName);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFileAtomically(filePath, JSON.stringify(reviewBatchesRun));
}

// What the prompt says about each file: its diff, shortened so every file fits, the requests it was edited for and the
// changed files it imports.
async function buildPromptFiles(
  repositoryRootPath: string,
  workingTreeChanges: readonly WorkingTreeChange[],
  agentContext: AgentContextResponse,
  requestIdByKey: ReadonlyMap<string, string>,
): Promise<ReviewBatchesPromptFile[]> {
  const fileTextByPath = new Map<string, string>();
  await Promise.all(
    workingTreeChanges.map(async (workingTreeChange) => {
      if (workingTreeChange.changeKind === "deleted" || workingTreeChange.diffKind !== "text") return;
      const fileRead = await readRepositoryTextFile(repositoryRootPath, workingTreeChange.path);
      if (fileRead.status === "read") fileTextByPath.set(workingTreeChange.path, fileRead.text);
    }),
  );
  const importedPathsByPath = findImportLinks(fileTextByPath);
  const fileAgentContextByPath = new Map(agentContext.files.map((fileAgentContext) => [fileAgentContext.path, fileAgentContext]));
  const diffCharactersPerFile = Math.min(
    MAXIMUM_DIFF_CHARACTERS_PER_FILE,
    Math.max(MINIMUM_DIFF_CHARACTERS_PER_FILE, Math.floor(MAXIMUM_TOTAL_DIFF_CHARACTERS / Math.max(1, workingTreeChanges.length))),
  );

  return [...workingTreeChanges]
    .sort((first, second) => first.path.localeCompare(second.path))
    .map((workingTreeChange) => {
      const isLockfile = LOCKFILE_FILE_NAMES.has(path.posix.basename(workingTreeChange.path));
      const shownDiff =
        workingTreeChange.diffText === null || workingTreeChange.diffKind !== "text" || isLockfile
          ? null
          : truncateDiffText(workingTreeChange.diffText, diffCharactersPerFile);
      const requestIds = [
        ...new Set(
          (fileAgentContextByPath.get(workingTreeChange.path)?.requests ?? []).flatMap((request) => requestIdByKey.get(requestKey(request)) ?? []),
        ),
      ];
      return {
        path: workingTreeChange.path,
        previousPath: workingTreeChange.previousPath,
        changeKind: workingTreeChange.changeKind,
        additions: workingTreeChange.additions,
        deletions: workingTreeChange.deletions,
        diffText: shownDiff?.diffText ?? null,
        isDiffTruncated: shownDiff?.isDiffTruncated ?? false,
        requestIds,
        importedPaths: importedPathsByPath.get(workingTreeChange.path) ?? [],
      };
    });
}

// Keeps what the answer says about files that are really changed, once per batch, drops what ends up empty, and
// quotes the requests it names in full.
export function checkReviewBatches(
  reviewBatchesAnswer: ReviewBatchesAnswer,
  changedPaths: readonly string[],
  requestById: ReadonlyMap<string, AgentRequest>,
): { sections: ReviewBatchSection[]; unbatchedFilePaths: string[] } {
  const changedPathSet = new Set(changedPaths);
  const batchedPaths = new Set<string>();
  const checkedSections = reviewBatchesAnswer.sections.flatMap((sectionAnswer) => {
    const batches = sectionAnswer.batches.flatMap((batchAnswer) => {
      const seenPaths = new Set<string>();
      const files = batchAnswer.files.filter((batchFile) => {
        if (!changedPathSet.has(batchFile.path) || seenPaths.has(batchFile.path)) return false;
        seenPaths.add(batchFile.path);
        return true;
      });
      if (files.length === 0) return [];
      files.forEach((batchFile) => batchedPaths.add(batchFile.path));
      const requests = [...new Set(batchAnswer.requestIds.map((requestId) => requestId.trim().toUpperCase()))]
        .flatMap((requestId) => requestById.get(requestId) ?? [])
        .sort((first, second) => first.timestamp.localeCompare(second.timestamp));
      return [{ title: batchAnswer.title, summary: batchAnswer.summary, requests, files }];
    });
    return batches.length > 0 ? [{ title: sectionAnswer.title, batches: orderAsBuilt(batches) }] : [];
  });
  const sections = orderAsBuilt(
    checkedSections.map((section) => ({ ...section, requests: section.batches.flatMap((batch) => batch.requests) })),
  ).map(({ title, batches }, sectionIndex): ReviewBatchSection => ({
    id: `s${sectionIndex + 1}`,
    title,
    batches: batches.map((batch, batchIndex) => ({ id: `s${sectionIndex + 1}-b${batchIndex + 1}`, ...batch })),
  }));
  return { sections, unbatchedFilePaths: changedPaths.filter((changedPath) => !batchedPaths.has(changedPath)) };
}

// The order the work was asked for, by each item's first request, so the batches keep their place from one run to the
// next and read as the story of the build. Items no request asked for follow, in Claude's order; Housekeeping is last.
function orderAsBuilt<Item extends { title: string; requests: readonly AgentRequest[] }>(items: readonly Item[]): Item[] {
  const firstRequestTime = (item: Item) =>
    item.requests.reduce<string | undefined>((earliest, request) => (earliest === undefined || request.timestamp < earliest ? request.timestamp : earliest), undefined);
  const rank = (item: Item) => (item.title.trim().toLowerCase() === "housekeeping" ? 2 : firstRequestTime(item) === undefined ? 1 : 0);
  // Array.prototype.sort is stable: equal items keep Claude's order.
  return [...items].sort(
    (first, second) => rank(first) - rank(second) || (firstRequestTime(first) ?? "").localeCompare(firstRequestTime(second) ?? ""),
  );
}

export async function runReviewBatches({
  repositoryRootPath,
  branchName,
  workingTreeChanges,
  agentContext,
  claudeExecutable,
  onEvent,
}: ReviewBatchesInput): Promise<ReviewBatchesRunResponse> {
  const startedAt = Date.now();
  onEvent({ type: "started", fileCount: workingTreeChanges.length });

  const numberedRequestByKey = numberRequests(agentContext);
  const requestIdByKey = new Map([...numberedRequestByKey].map(([key, { requestId }]) => [key, requestId]));
  const requestById = new Map([...numberedRequestByKey.values()].map(({ requestId, request }) => [requestId, request]));
  const promptRequests: ReviewBatchesPromptRequest[] = [...numberedRequestByKey.values()].map(({ requestId, request }) => ({
    requestId,
    timestamp: request.timestamp,
    text: request.text.length > MAXIMUM_REQUEST_PROMPT_CHARACTERS ? `${request.text.slice(0, MAXIMUM_REQUEST_PROMPT_CHARACTERS)}…` : request.text,
  }));
  const promptFiles = await buildPromptFiles(repositoryRootPath, workingTreeChanges, agentContext, requestIdByKey);
  const prompt = buildReviewBatchesPrompt({ requests: promptRequests, promptFiles });

  const cacheKey = buildCacheKey({
    featureName: REVIEW_BATCHES_FEATURE_NAME,
    promptVersion: REVIEW_BATCHES_PROMPT_VERSION,
    inputHash: hashContent(prompt),
    modelName: claudeExecutable?.modelName,
  });
  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, reviewBatchesAnswerSchema);
  let reviewBatchesAnswer = cachedAnswer;
  let costUsd = 0;
  if (reviewBatchesAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: reviewBatchesAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: REVIEW_BATCHES_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
    });
    reviewBatchesAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, reviewBatchesAnswer);
  }

  const reviewBatchesRun: ReviewBatchesRunResponse = {
    ...checkReviewBatches(
      reviewBatchesAnswer,
      workingTreeChanges.map((workingTreeChange) => workingTreeChange.path),
      requestById,
    ),
    diffHashByPath: Object.fromEntries(workingTreeChanges.map((workingTreeChange) => [workingTreeChange.path, workingTreeChange.diffHash])),
    isFromCache: cachedAnswer !== undefined,
    generatedAt: new Date().toISOString(),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  await storeReviewBatches(repositoryRootPath, branchName, reviewBatchesRun);
  onEvent({ type: "completed", reviewBatchesRun });
  return reviewBatchesRun;
}
