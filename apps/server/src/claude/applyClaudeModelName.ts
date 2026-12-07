import { DEFAULT_CLAUDE_EXECUTABLE } from "./constants";
import type { ClaudeExecutable } from "./types";

// The model rides on the executable, which every feature already passes to runClaude and its cache key.
export function applyClaudeModelName(
  claudeExecutable: ClaudeExecutable | undefined,
  modelName: string | undefined,
): ClaudeExecutable | undefined {
  if (modelName === undefined) return claudeExecutable;
  return { ...(claudeExecutable ?? DEFAULT_CLAUDE_EXECUTABLE), modelName };
}
