import { spawn } from "cross-spawn";
import { z } from "zod";
import type { ClaudeAccountResponse } from "@reviewdesk/shared";
import { CLAUDE_LOGIN_HINT } from "./constants";
import { killProcessTree } from "./spawnClaude";
import type { ClaudeExecutable } from "./types";

const AUTH_STATUS_TIMEOUT_MILLISECONDS = 15_000;

// What `claude auth status --json` prints; only the fields shown are read, and any of them may be missing.
const authStatusSchema = z.object({
  loggedIn: z.boolean(),
  authMethod: z.string().optional(),
  email: z.string().nullish(),
  orgName: z.string().nullish(),
  subscriptionType: z.string().nullish(),
  planTier: z.string().nullish(),
  configDirectory: z.string().nullish(),
});

// Asks Claude Code which account it is signed in with: a local check, no model call. Uses the same executable and
// environment as the runs, so it names the account they are billed to.
export async function readClaudeAccount(claudeExecutable: ClaudeExecutable): Promise<ClaudeAccountResponse> {
  let outputText: string;
  try {
    outputText = await runAuthStatus(claudeExecutable);
  } catch (error) {
    return { status: "unknown", message: error instanceof Error ? error.message : String(error) };
  }
  const parsedStatus = authStatusSchema.safeParse(parseJson(outputText));
  if (!parsedStatus.success) {
    return { status: "unknown", message: "This version of Claude Code doesn't report its login. Update Claude Code to see the account." };
  }
  const authStatus = parsedStatus.data;
  const configDirectory = authStatus.configDirectory || null;
  if (!authStatus.loggedIn) return { status: "signed-out", configDirectory };
  return {
    status: "signed-in",
    authMethod: authStatus.authMethod ?? "unknown",
    email: authStatus.email || null,
    organizationName: authStatus.orgName || null,
    planName: describePlan(authStatus.subscriptionType, authStatus.planTier),
    configDirectory,
  };
}

// "max" with tier "default_claude_max_20x" reads "Max 20x"; "pro" reads "Pro".
export function describePlan(subscriptionType: string | null | undefined, planTier: string | null | undefined) {
  if (!subscriptionType) return null;
  const planName = subscriptionType.charAt(0).toUpperCase() + subscriptionType.slice(1);
  const usageMultiple = planTier?.match(/_(\d+x)$/)?.[1];
  return usageMultiple ? `${planName} ${usageMultiple}` : planName;
}

function parseJson(outputText: string): unknown {
  try {
    return JSON.parse(outputText);
  } catch {
    return undefined;
  }
}

function runAuthStatus(claudeExecutable: ClaudeExecutable) {
  return new Promise<string>((resolve, reject) => {
    const claudeProcess = spawn(claudeExecutable.command, [...claudeExecutable.leadingArguments, "auth", "status", "--json"], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    const timeoutHandle = setTimeout(() => {
      killProcessTree(claudeProcess);
      reject(new Error("Claude Code didn't report its login in time."));
    }, AUTH_STATUS_TIMEOUT_MILLISECONDS);
    claudeProcess.stdout?.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    claudeProcess.stderr?.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    claudeProcess.on("error", (spawnError: NodeJS.ErrnoException) => {
      clearTimeout(timeoutHandle);
      reject(new Error(spawnError.code === "ENOENT" ? `The \`claude\` command was not found. ${CLAUDE_LOGIN_HINT}` : spawnError.message));
    });
    claudeProcess.on("close", () => {
      clearTimeout(timeoutHandle);
      const stdoutText = Buffer.concat(stdoutChunks).toString("utf8").trim();
      const stderrText = Buffer.concat(stderrChunks).toString("utf8").trim();
      // cmd.exe reports a missing command as exit code 1 with this text instead of ENOENT.
      if (stdoutText === "" && /is not recognized as an internal or external command/i.test(stderrText)) {
        reject(new Error(`The \`claude\` command was not found. ${CLAUDE_LOGIN_HINT}`));
        return;
      }
      // A signed-out CLI still prints its status, with a non-zero exit code: the output decides, not the code.
      resolve(stdoutText);
    });
  });
}
