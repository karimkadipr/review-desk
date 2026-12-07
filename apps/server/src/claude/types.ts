export type ClaudeExecutable = {
  command: string;
  leadingArguments: string[];
  // Passed as `--model`; undefined keeps Claude Code's own default model.
  modelName?: string;
};

export type ClaudeFailureKind = "not-installed" | "not-logged-in" | "timed-out" | "call-failed" | "invalid-output";
