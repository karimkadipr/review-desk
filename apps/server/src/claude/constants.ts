import type { ClaudeExecutable, ClaudeFailureKind } from "./types";

export const DEFAULT_CLAUDE_EXECUTABLE: ClaudeExecutable = { command: "claude", leadingArguments: [] };

export const DEFAULT_CLAUDE_TIMEOUT_MILLISECONDS = 120_000;

export const MAXIMUM_PARALLEL_CLAUDE_CALLS = 3;

// Headless: no MCP servers, no user settings or hooks, nothing saved as a session. Tools and the output format are
// added per call.
export const CLAUDE_HEADLESS_ARGUMENTS = [
  "-p",
  "--strict-mcp-config",
  "--setting-sources",
  "",
  "--no-session-persistence",
];

// One JSON envelope at the end.
export const JSON_OUTPUT_ARGUMENTS = ["--output-format", "json"];

// One JSON line per message as Claude works, ending with the same envelope: shows what it reads while it reads.
export const STREAMED_OUTPUT_ARGUMENTS = ["--output-format", "stream-json", "--verbose"];

export const CLAUDE_MODEL_OPTION = "--model";

// The default for every call: Claude sees only the prompt.
export const NO_TOOLS_ARGUMENTS = ["--tools", ""];

// The tools a call that may read the repository gets: they can only read, and anything else is refused, not asked.
export const READ_ONLY_TOOL_NAMES = ["Read", "Grep", "Glob"];

// Aliases ("sonnet"), full names ("claude-sonnet-5-0", "claude-opus-5-5[1m]") and provider ids ("us.anthropic.claude-sonnet-5-0-v1:0").
// Rejects spaces and shell characters, since on Windows the name passes through the claude.cmd shim.
export const CLAUDE_MODEL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/@[\]-]*$/;

export const CLAUDE_MODEL_ENVIRONMENT_VARIABLE = "REVIEWDESK_MODEL";

export const NOT_LOGGED_IN_PATTERN = /not logged in|\/login|log in|invalid api key|authenticat|credential/i;

export const CLAUDE_LOGIN_HINT = "Install Claude Code and run `claude` once in a terminal to log in.";

// Every later call would fail the same way, so these end a whole run instead of one batch.
export const RUN_ENDING_FAILURE_KINDS: readonly ClaudeFailureKind[] = ["not-installed", "not-logged-in"];
