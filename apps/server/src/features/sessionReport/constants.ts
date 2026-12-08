// How many session files are read: more than the agent context, since struggles anywhere on the branch count.
export const MAXIMUM_SESSION_REPORT_FILES = 60;

export const MAXIMUM_REQUEST_CHARACTERS = 400;
export const MAXIMUM_COMMAND_CHARACTERS = 200;
export const MAXIMUM_ERROR_EXCERPT_CHARACTERS = 300;
export const MAXIMUM_TURNS = 200;
export const MAXIMUM_FAILED_COMMANDS = 25;
export const MAXIMUM_ROUGH_SPOTS = 25;

// A message that reads as "that's not right": the start of what the developer typed after the agent had worked.
export const CORRECTION_START_PATTERN =
  /^(no\b|nope\b|not\s+(like|what|that|quite|right)|don'?t\b|do not\b|stop\b|wait\b|wrong\b|that'?s\s+(not|wrong|incorrect|broken)|this\s+(is\s+)?(not|wrong|broken|doesn'?t)|it'?s\s+(not|still|wrong|broken)|still\b|revert\b|undo\b|roll\s*back\b|why\s+(did|is|are|does|do)\b|you\s+(broke|didn'?t|forgot|removed|deleted|missed|changed)|instead\b|actually\b|again\b|hmm\b|ugh\b)/i;

export const CORRECTION_ANYWHERE_PATTERN =
  /\b(doesn'?t\s+work|not\s+working|isn'?t\s+working|still\s+(fails?|failing|broken|not|wrong|doesn'?t|the\s+same)|you\s+broke|broke\s+(it|the)|that'?s\s+wrong|wrong\s+(file|place|approach)|i\s+said|i\s+told\s+you|as\s+i\s+said|please\s+revert|undo\s+(that|this|it))\b/i;

export const INTERRUPTION_PATTERN = /^\s*\[Request interrupted by user/;

export const REJECTED_TOOL_USE_PATTERN = /doesn'?t want to proceed with this tool use|tool use was rejected|user rejected/i;

// Tool errors that mean an edit didn't apply.
export const FAILED_EDIT_TOOL_NAMES = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]);

export const SHELL_TOOL_NAMES = new Set(["Bash", "PowerShell"]);
