import { buildCacheKey } from "../../cache/buildCacheKey";
import { TRIAGE_FEATURE_NAME, TRIAGE_PROMPT_VERSION } from "../../claude/prompts/triage/constants";
import { hashContent } from "../../git/hashContent";
import type { WorkingTreeChange } from "../../git/types";

// One entry per file, so editing one file re-sends only that file, not its whole batch.
export function buildFileTriageCacheKey(workingTreeChange: WorkingTreeChange, modelName: string | undefined) {
  const inputHash = hashContent(
    [
      workingTreeChange.path,
      workingTreeChange.previousPath ?? "",
      workingTreeChange.changeKind,
      workingTreeChange.diffHash ?? "",
    ].join("\0"),
  );
  return buildCacheKey({
    featureName: TRIAGE_FEATURE_NAME,
    promptVersion: TRIAGE_PROMPT_VERSION,
    inputHash,
    modelName,
  });
}
