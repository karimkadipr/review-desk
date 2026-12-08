import type { ChildProcess } from "node:child_process";
import { spawn } from "cross-spawn";
import { ClaudeRunnerError } from "./ClaudeRunnerError";
import {
  CLAUDE_HEADLESS_ARGUMENTS,
  CLAUDE_LOGIN_HINT,
  CLAUDE_MODEL_OPTION,
  JSON_OUTPUT_ARGUMENTS,
  NOT_LOGGED_IN_PATTERN,
  STREAMED_OUTPUT_ARGUMENTS,
} from "./constants";
import { buildToolArguments, type CodeReadingLimits } from "./buildToolArguments";
import type { ClaudeExecutable } from "./types";

type SpawnClaudeInput = {
  prompt: string;
  extraArguments: string[];
  // Set only for calls that may read the repository; every other call gets no tools.
  codeReadingLimits?: CodeReadingLimits;
  workingDirectory: string;
  timeoutMilliseconds: number;
  claudeExecutable: ClaudeExecutable;
  // Given, the output is streamed and each complete line is passed on as it arrives.
  onOutputLine?: (outputLine: string) => void;
};

// Resolves with the CLI's stdout. The prompt goes through stdin: Windows caps command lines near 32k characters.
export function spawnClaude({
  prompt,
  extraArguments,
  codeReadingLimits,
  workingDirectory,
  timeoutMilliseconds,
  claudeExecutable,
  onOutputLine,
}: SpawnClaudeInput): Promise<string> {
  return new Promise((resolve, reject) => {
    const claudeProcess = spawn(
      claudeExecutable.command,
      [
        ...claudeExecutable.leadingArguments,
        ...CLAUDE_HEADLESS_ARGUMENTS,
        ...(onOutputLine ? STREAMED_OUTPUT_ARGUMENTS : JSON_OUTPUT_ARGUMENTS),
        ...buildToolArguments(codeReadingLimits),
        ...buildModelArguments(claudeExecutable.modelName),
        ...extraArguments,
      ],
      { cwd: workingDirectory, stdio: ["pipe", "pipe", "pipe"], windowsHide: true },
    );
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let hasTimedOut = false;

    const timeoutHandle = setTimeout(() => {
      hasTimedOut = true;
      killProcessTree(claudeProcess);
    }, timeoutMilliseconds);

    let unfinishedLine = "";
    claudeProcess.stdout?.on("data", (chunk: Buffer) => {
      stdoutChunks.push(chunk);
      if (!onOutputLine) return;
      const outputLines = (unfinishedLine + chunk.toString("utf8")).split("\n");
      unfinishedLine = outputLines.pop() ?? "";
      outputLines.forEach((outputLine) => onOutputLine(outputLine));
    });
    claudeProcess.stderr?.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    // The process may exit before reading stdin (e.g. not installed); that is reported by "error"/"close".
    claudeProcess.stdin?.on("error", () => undefined);

    claudeProcess.on("error", (spawnError: NodeJS.ErrnoException) => {
      clearTimeout(timeoutHandle);
      if (spawnError.code === "ENOENT") {
        reject(new ClaudeRunnerError("not-installed", `The \`claude\` command was not found. ${CLAUDE_LOGIN_HINT}`));
        return;
      }
      reject(new ClaudeRunnerError("call-failed", `Could not start Claude Code: ${spawnError.message}`));
    });

    claudeProcess.on("close", (exitCode) => {
      clearTimeout(timeoutHandle);
      const stdoutText = Buffer.concat(stdoutChunks).toString("utf8");
      const stderrText = Buffer.concat(stderrChunks).toString("utf8").trim();

      if (hasTimedOut) {
        reject(
          new ClaudeRunnerError("timed-out", `Claude didn't answer within ${Math.round(timeoutMilliseconds / 1000)} s.`),
        );
        return;
      }
      // A failed call still prints a JSON envelope on stdout; only treat an empty stdout as a process failure.
      if (stdoutText.trim() !== "") {
        resolve(stdoutText);
        return;
      }
      // cmd.exe reports a missing command as exit code 1 with this text instead of ENOENT.
      if (/is not recognized as an internal or external command/i.test(stderrText)) {
        reject(new ClaudeRunnerError("not-installed", `The \`claude\` command was not found. ${CLAUDE_LOGIN_HINT}`));
        return;
      }
      if (NOT_LOGGED_IN_PATTERN.test(stderrText)) {
        reject(new ClaudeRunnerError("not-logged-in", `Claude Code isn't logged in. ${CLAUDE_LOGIN_HINT}`));
        return;
      }
      reject(
        new ClaudeRunnerError(
          "call-failed",
          `Claude Code exited with code ${exitCode} and no output.${stderrText ? ` ${stderrText}` : ""}`,
        ),
      );
    });

    claudeProcess.stdin?.end(prompt, "utf8");
  });
}

function buildModelArguments(modelName: string | undefined) {
  return modelName === undefined ? [] : [CLAUDE_MODEL_OPTION, modelName];
}

// On Windows `claude` is a .cmd shim: killing the shell alone would leave the node process running.
export function killProcessTree(childProcess: ChildProcess) {
  if (process.platform === "win32" && childProcess.pid !== undefined) {
    spawn("taskkill", ["/pid", String(childProcess.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    return;
  }
  childProcess.kill("SIGKILL");
}
