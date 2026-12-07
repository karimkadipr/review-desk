import type { DiffKind } from "@reviewdesk/shared";

export const SECRET_FILE_SCORE = 8;

export const MISSING_FROM_ANSWER_SCORE = 5;

// A full batch (25 files, 40k characters) takes Opus well past the runner's 120 s default.
export const TRIAGE_BATCH_TIMEOUT_MILLISECONDS = 300_000;

export const NOT_SENT_TO_CLAUDE_REASONS: Record<Exclude<DiffKind, "text" | "excluded">, string> = {
  binary: "Binary file: not sent to Claude.",
  "too-large": "Too large to read: not sent to Claude.",
  unreadable: "Couldn't be read: not sent to Claude.",
};
