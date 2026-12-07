import { fileURLToPath } from "node:url";
import type { ClaudeExecutable } from "../claude/types";

const FAKE_CLAUDE_SCRIPT_PATH = fileURLToPath(new URL("./fakeClaude.mjs", import.meta.url));

export function createFakeClaudeExecutable(scenario: string): ClaudeExecutable {
  return { command: process.execPath, leadingArguments: [FAKE_CLAUDE_SCRIPT_PATH, scenario] };
}
