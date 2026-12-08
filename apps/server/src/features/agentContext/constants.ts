// Claude Code tools that write a file and record its path. Shell commands can change files too, but leave no path.
export const AGENT_EDIT_TOOL_NAMES = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit"]);

// The tool that starts a helper agent ("Task" in older Claude Code versions).
export const HELPER_AGENT_TOOL_NAMES = new Set(["Agent", "Task"]);

// Only the newest sessions are read: older ones rarely explain an uncommitted change.
export const MAXIMUM_SESSION_FILES = 30;

export const MAXIMUM_REQUESTS_PER_FILE = 3;
export const MAXIMUM_REQUEST_CHARACTERS = 700;
export const MAXIMUM_AGENT_NOTES_PER_FILE = 2;
export const MAXIMUM_AGENT_NOTE_CHARACTERS = 400;
export const MAXIMUM_HELPER_AGENT_TASK_CHARACTERS = 120;

// The task as a whole, sent once per triage batch: the newest requests win.
export const MAXIMUM_TASK_REQUESTS = 15;
export const MAXIMUM_TASK_REQUEST_CHARACTERS = 6_000;

// How many of a session's requests from just before the last commit still count as the task.
export const MAXIMUM_REQUESTS_BEFORE_COMMIT = 3;

// IDE context Claude Code attaches to a typed message; it is not part of what the developer asked.
export const IDE_CONTEXT_TAG_PATTERN = /<(ide_[a-z_]+)>[\s\S]*?<\/\1>/g;

// The agent's running commentary about its own process ("Let me check…", "That edit didn't apply…") says nothing
// about the change, so it is not kept as a note. Short lines are dropped for the same reason.
export const PROCESS_NARRATION_PATTERN =
  /^(let me|let's|now\b|next\b|first\b|ok\b|okay\b|good\b|great\b|hmm|oops|checking|running|reading|looking|i'll (check|run|read|look|try|verify|fix|retry|re-?run|make it)|i need to|that (replacement|edit|command|didn't)|the (replacement|edit|command) (didn't|failed))|didn't apply|failed to apply|typecheck|tests? (pass|fail)/i;
export const MINIMUM_AGENT_NOTE_CHARACTERS = 30;
