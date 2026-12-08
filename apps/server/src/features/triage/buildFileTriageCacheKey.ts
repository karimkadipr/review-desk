import type { AgentRequest, FileAgentContext } from "@reviewdesk/shared";
import { buildCacheKey } from "../../cache/buildCacheKey";
import { TRIAGE_FEATURE_NAME, TRIAGE_PROMPT_VERSION } from "../../claude/prompts/triage/constants";
import { hashContent } from "../../git/hashContent";
import type { WorkingTreeChange } from "../../git/types";

type FileTriageCacheKeyInput = {
  workingTreeChange: WorkingTreeChange;
  modelName: string | undefined;
  fileAgentContext?: FileAgentContext;
  // Undefined when no session history was found: the key is then the diff-only one.
  taskRequests?: readonly AgentRequest[];
  // The reviewer's own rules: editing them re-scores every file. Empty keeps the keys made before rules existed.
  triageRulesText?: string;
};

// One entry per file, so editing one file re-sends only that file, not its whole batch. With session history the
// key also holds the file's own context and the task as it stood when the file was last edited: later messages
// don't change why it was edited, so chatting on doesn't re-score files the agent has finished with.
export function buildFileTriageCacheKey({ workingTreeChange, modelName, fileAgentContext, taskRequests, triageRulesText }: FileTriageCacheKeyInput) {
  const taskRequestsAtLastEdit = fileAgentContext
    ? taskRequests?.filter((request) => request.timestamp <= fileAgentContext.lastEditedAt)
    : taskRequests;
  const inputHash = hashContent(
    [
      workingTreeChange.path,
      workingTreeChange.previousPath ?? "",
      workingTreeChange.changeKind,
      workingTreeChange.diffHash ?? "",
      taskRequests === undefined
        ? ""
        : JSON.stringify([
            fileAgentContext?.requests.map((request) => request.text) ?? null,
            fileAgentContext?.agentNotes ?? null,
            taskRequestsAtLastEdit?.map((request) => request.text),
          ]),
      ...(triageRulesText ? [`rules:${triageRulesText}`] : []),
    ].join("\0"),
  );
  return buildCacheKey({
    featureName: TRIAGE_FEATURE_NAME,
    promptVersion: TRIAGE_PROMPT_VERSION,
    inputHash,
    modelName,
  });
}
