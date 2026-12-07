import type { ClaudeFailureKind } from "./types";

export class ClaudeRunnerError extends Error {
  readonly failureKind: ClaudeFailureKind;

  constructor(failureKind: ClaudeFailureKind, message: string) {
    super(message);
    this.name = "ClaudeRunnerError";
    this.failureKind = failureKind;
  }
}
