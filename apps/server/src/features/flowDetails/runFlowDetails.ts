import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { flowDetailsAnswerSchema, flowDetailsRunResponseSchema } from "@reviewdesk/shared";
import type {
  DataFlow,
  FlowDetailsAnswer,
  FlowDetailsRunEvent,
  FlowDetailsRunResponse,
  FlowStepDetail,
} from "@reviewdesk/shared";
import { describeBranchComparison } from "../../branch/describeBranchComparison";
import type { BranchSnapshot } from "../../branch/readBranchSnapshot";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { ensureReviewdeskFolder } from "../../cache/ensureReviewdeskFolder";
import { REVIEWDESK_FOLDER_NAME } from "../../cache/constants";
import { readCachedResult } from "../../cache/readCachedResult";
import { writeCachedResult } from "../../cache/writeCachedResult";
import { writeFileAtomically } from "../../cache/writeFileAtomically";
import { buildFlowDetailsPrompt } from "../../claude/prompts/flowDetails/buildFlowDetailsPrompt";
import { FLOW_DETAILS_FEATURE_NAME, FLOW_DETAILS_PROMPT_VERSION } from "../../claude/prompts/flowDetails/constants";
import { runClaude } from "../../claude/runClaude";
import type { ClaudeExecutable } from "../../claude/types";
import { hashContent } from "../../git/hashContent";
import { readRepositoryTextFile } from "../../git/readRepositoryTextFile";
import { isSnippetInDiff } from "../learn/isSnippetInDiff";
import { FLOW_DETAILS_CALL_TIMEOUT_MILLISECONDS, FLOW_DETAILS_MAXIMUM_COST_USD } from "./constants";
import { findSymbolLine } from "./findSymbolLine";

type FlowDetailsInput = {
  repositoryRootPath: string;
  branchSnapshot: BranchSnapshot;
  claudeExecutable?: ClaudeExecutable;
};

// Every flow's details for a branch live in one file, each with the flow it was made for and the key of its inputs.
const storedFlowDetailsEntrySchema = flowDetailsRunResponseSchema.extend({ flowSignature: z.string(), cacheKey: z.string() });
const storedFlowDetailsFileSchema = z.object({ entriesByFlowId: z.record(z.string(), storedFlowDetailsEntrySchema) });
type StoredFlowDetailsEntry = z.infer<typeof storedFlowDetailsEntrySchema>;

const EMPTY_STEP_DETAIL: FlowDetailsAnswer["steps"][number] = {
  symbol: "",
  inputs: [],
  calls: [],
  output: { name: "", type: "", description: "" },
  sideEffects: [],
  errors: [],
  handsOver: "",
};

// Which flow the details belong to: a new Data flow run may reuse an id for a different flow.
function readFlowSignature(flow: DataFlow) {
  return hashContent(
    JSON.stringify([flow.name, flow.steps.map((flowStep) => [flowStep.layer, flowStep.title, flowStep.path])]),
  );
}

function flowDetailsFilePath(repositoryRootPath: string, branchName: string) {
  return path.join(repositoryRootPath, REVIEWDESK_FOLDER_NAME, "latest", FLOW_DETAILS_FEATURE_NAME, `${encodeURIComponent(branchName)}.json`);
}

async function readStoredEntries(repositoryRootPath: string, branchName: string): Promise<Record<string, StoredFlowDetailsEntry>> {
  const fileText = await readFile(flowDetailsFilePath(repositoryRootPath, branchName), "utf8").catch(() => undefined);
  if (fileText === undefined) return {};
  try {
    const parsedFile = storedFlowDetailsFileSchema.safeParse(JSON.parse(fileText));
    return parsedFile.success ? parsedFile.data.entriesByFlowId : {};
  } catch {
    return {};
  }
}

// Two flows detailed at once both update the branch's file: each update waits for the one before it.
let storedEntriesUpdate: Promise<unknown> = Promise.resolve();

function storeEntry(repositoryRootPath: string, branchName: string, flowId: string, storedEntry: StoredFlowDetailsEntry) {
  const update = storedEntriesUpdate.then(async () => {
    await ensureReviewdeskFolder(repositoryRootPath);
    const filePath = flowDetailsFilePath(repositoryRootPath, branchName);
    await mkdir(path.dirname(filePath), { recursive: true });
    const entriesByFlowId = { ...(await readStoredEntries(repositoryRootPath, branchName)), [flowId]: storedEntry };
    await writeFileAtomically(filePath, JSON.stringify({ entriesByFlowId }));
  });
  storedEntriesUpdate = update.catch(() => undefined);
  return update;
}

// The prompt and the files the flow passes through, as they are now: a change to either makes new details due.
async function prepareFlowDetails({ repositoryRootPath, branchSnapshot, claudeExecutable }: FlowDetailsInput, flow: DataFlow) {
  const prompt = buildFlowDetailsPrompt({ comparisonDescription: describeBranchComparison(branchSnapshot.branchComparison), flow });
  const filePaths = [...new Set(flow.steps.map((flowStep) => flowStep.path).filter((filePath) => filePath !== ""))].sort();
  const fileTextByPath = new Map<string, string>();
  await Promise.all(
    filePaths.map(async (filePath) => {
      const fileRead = await readRepositoryTextFile(repositoryRootPath, filePath);
      if (fileRead.status === "read") fileTextByPath.set(filePath, fileRead.text);
    }),
  );
  const fileHashes = filePaths.map((filePath) => `${filePath}:${hashContent(fileTextByPath.get(filePath) ?? "")}`).join("\n");
  const cacheKey = buildCacheKey({
    featureName: FLOW_DETAILS_FEATURE_NAME,
    promptVersion: FLOW_DETAILS_PROMPT_VERSION,
    inputHash: hashContent(`${prompt}\0${fileHashes}`),
    modelName: claudeExecutable?.modelName,
  });
  return { prompt, cacheKey, fileTextByPath };
}

// Lines the answer up with the flow's steps, and checks it against the files: where each symbol is, and whether each
// call's code is really there.
function checkStepDetails(
  flow: DataFlow,
  flowDetailsAnswer: FlowDetailsAnswer,
  fileTextByPath: ReadonlyMap<string, string>,
  diffTextByPath: ReadonlyMap<string, string>,
): FlowStepDetail[] {
  return flow.steps.map((flowStep, stepIndex) => {
    const stepDetail = flowDetailsAnswer.steps[stepIndex] ?? EMPTY_STEP_DETAIL;
    const fileText = fileTextByPath.get(flowStep.path);
    const searchedTexts = [fileText, diffTextByPath.get(flowStep.path)].filter((text): text is string => text !== undefined);
    return {
      ...stepDetail,
      symbolLine: fileText === undefined || stepDetail.symbol.trim() === "" ? null : findSymbolLine(fileText, stepDetail.symbol),
      calls: stepDetail.calls.map((flowCall) => ({
        ...flowCall,
        isCodeVerified: flowCall.code.trim() !== "" && searchedTexts.some((searchedText) => isSnippetInDiff(flowCall.code, searchedText)),
      })),
    };
  });
}

// The details already made for these flows, whatever the files are now: marked out of date when a file has changed.
// Never calls Claude.
export async function readStoredFlowDetails(
  flowDetailsInput: FlowDetailsInput,
  flows: readonly DataFlow[],
): Promise<Record<string, FlowDetailsRunResponse>> {
  const { repositoryRootPath, branchSnapshot } = flowDetailsInput;
  const storedEntries = await readStoredEntries(repositoryRootPath, branchSnapshot.branchComparison.currentBranchName);
  const flowDetailsByFlowId: Record<string, FlowDetailsRunResponse> = {};
  await Promise.all(
    flows.map(async (flow) => {
      const storedEntry = storedEntries[flow.id];
      if (!storedEntry || storedEntry.flowSignature !== readFlowSignature(flow)) return;
      const { cacheKey } = await prepareFlowDetails(flowDetailsInput, flow);
      const { flowSignature: _flowSignature, cacheKey: storedCacheKey, ...flowDetailsRun } = storedEntry;
      flowDetailsByFlowId[flow.id] = { ...flowDetailsRun, isCurrent: storedCacheKey === cacheKey, isFromCache: true };
    }),
  );
  return flowDetailsByFlowId;
}

export async function runFlowDetails(
  flowDetailsInput: FlowDetailsInput & { flow: DataFlow; onEvent: (flowDetailsRunEvent: FlowDetailsRunEvent) => void },
): Promise<FlowDetailsRunResponse> {
  const startedAt = Date.now();
  const { repositoryRootPath, branchSnapshot, claudeExecutable, flow, onEvent } = flowDetailsInput;
  const { prompt, cacheKey, fileTextByPath } = await prepareFlowDetails(flowDetailsInput, flow);
  onEvent({ type: "started", fileCount: new Set(flow.steps.map((flowStep) => flowStep.path)).size });

  const cachedAnswer = await readCachedResult(repositoryRootPath, cacheKey, flowDetailsAnswerSchema);
  let flowDetailsAnswer = cachedAnswer;
  let costUsd = 0;
  if (flowDetailsAnswer === undefined) {
    const claudeRun = await runClaude({
      prompt,
      responseSchema: flowDetailsAnswerSchema,
      workingDirectory: repositoryRootPath,
      timeoutMilliseconds: FLOW_DETAILS_CALL_TIMEOUT_MILLISECONDS,
      claudeExecutable,
      codeReadingLimits: { maximumCostUsd: FLOW_DETAILS_MAXIMUM_COST_USD },
      onActivity: (message) => onEvent({ type: "activity", message }),
    });
    flowDetailsAnswer = claudeRun.response;
    costUsd = claudeRun.costUsd;
    await writeCachedResult(repositoryRootPath, cacheKey, flowDetailsAnswer);
  }

  const diffTextByPath = new Map(
    branchSnapshot.branchChanges.flatMap((branchChange) =>
      branchChange.diffText === null ? [] : [[branchChange.path, branchChange.diffText] as const],
    ),
  );
  const flowDetailsRun: FlowDetailsRunResponse = {
    flowId: flow.id,
    steps: checkStepDetails(flow, flowDetailsAnswer, fileTextByPath, diffTextByPath),
    isFromCache: cachedAnswer !== undefined,
    isCurrent: true,
    generatedAt: new Date().toISOString(),
    costUsd,
    durationMilliseconds: Date.now() - startedAt,
  };
  await storeEntry(repositoryRootPath, branchSnapshot.branchComparison.currentBranchName, flow.id, {
    ...flowDetailsRun,
    flowSignature: readFlowSignature(flow),
    cacheKey,
  });
  onEvent({ type: "completed", flowDetailsRun });
  return flowDetailsRun;
}
