// Where PLAN.md asks the coding agent to log its decisions, relative to the repository root (always "/" separators).
export const DECISION_LOG_RELATIVE_PATH = ".ai/decisions.jsonl";

// A log larger than this is almost certainly not a hand-written decision log; it is read up to this size.
export const MAXIMUM_DECISION_LOG_BYTES = 1_000_000;

// Claude may read the repository during the call, so it gets longer than a prompt-only call, and a spending cap.
export const DECISIONS_CALL_TIMEOUT_MILLISECONDS = 600_000;

export const DECISIONS_MAXIMUM_COST_USD = 3;

// Transcript limits: the newest sessions and messages win, since they are the ones that built the current change.
export const MAXIMUM_TRANSCRIPT_SESSIONS = 5;
export const MAXIMUM_TRANSCRIPT_FILE_BYTES = 100_000_000;
export const MAXIMUM_TRANSCRIPT_MESSAGE_CHARACTERS = 2_000;
export const MAXIMUM_TOTAL_TRANSCRIPT_CHARACTERS = 60_000;

// Diff limits: the diff is the last-resort source and supplies file names, so it gets a smaller share of the prompt.
export const MAXIMUM_DECISION_DIFF_CHARACTERS_PER_FILE = 4_000;
export const MAXIMUM_TOTAL_DECISION_DIFF_CHARACTERS = 80_000;

export const MAXIMUM_DECISIONS = 25;

// User messages that are Claude Code plumbing rather than something the developer typed.
export const TRANSCRIPT_PLUMBING_MESSAGE_PATTERN =
  /^\s*(<command-|<local-command-|Caveat: |\[Request interrupted)/;

export const TRANSCRIPT_SYSTEM_TAG_PATTERN =
  /<(system-reminder|local-command-stdout|command-[a-z]+)>[\s\S]*?<\/\1>/g;

// The area given to a log entry Claude left out, so it still has a group.
export const FALLBACK_DECISION_AREA = "Other";
