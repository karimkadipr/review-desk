// One call reads the whole change, so it gets longer than the runner's 120 s default.
export const REVIEW_BATCHES_CALL_TIMEOUT_MILLISECONDS = 600_000;

// The diffs sent in all, shared out between the files; past it each file's diff is cut shorter.
export const MAXIMUM_TOTAL_DIFF_CHARACTERS = 150_000;

// No file's diff is cut below this, nor sent longer than the second: grouping needs the gist, not every line.
export const MINIMUM_DIFF_CHARACTERS_PER_FILE = 600;

export const MAXIMUM_DIFF_CHARACTERS_PER_FILE = 6_000;

// A request is quoted up to this length in the prompt, in full in the answer.
export const MAXIMUM_REQUEST_PROMPT_CHARACTERS = 800;
