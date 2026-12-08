import { SECRET_PATH_PATTERNS } from "../git/constants";
import { NO_TOOLS_ARGUMENTS, READ_ONLY_TOOL_NAMES } from "./constants";

export type CodeReadingLimits = {
  // Claude Code stops the call once it has spent this much.
  maximumCostUsd: number;
};

// Without limits, no tools. With them: read and search only, secret files denied, and "dontAsk" so any other tool is
// refused outright instead of waiting for a prompt nobody can answer.
export function buildToolArguments(codeReadingLimits: CodeReadingLimits | undefined) {
  if (!codeReadingLimits) return NO_TOOLS_ARGUMENTS;
  const toolList = READ_ONLY_TOOL_NAMES.join(",");
  return [
    "--tools",
    toolList,
    "--allowedTools",
    toolList,
    "--disallowedTools",
    SECRET_PATH_PATTERNS.map((secretPathPattern) => `Read(${secretPathPattern})`).join(","),
    "--permission-mode",
    "dontAsk",
    "--max-budget-usd",
    String(codeReadingLimits.maximumCostUsd),
  ];
}
