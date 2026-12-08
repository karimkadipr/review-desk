import pLimit from "p-limit";
import { z } from "zod";
import { ClaudeRunnerError } from "./ClaudeRunnerError";
import {
  CLAUDE_LOGIN_HINT,
  DEFAULT_CLAUDE_EXECUTABLE,
  DEFAULT_CLAUDE_TIMEOUT_MILLISECONDS,
  MAXIMUM_PARALLEL_CLAUDE_CALLS,
  NOT_LOGGED_IN_PATTERN,
} from "./constants";
import { describeClaudeActivity } from "./describeClaudeActivity";
import { extractJsonFromText } from "./extractJsonFromText";
import type { CodeReadingLimits } from "./buildToolArguments";
import { spawnClaude } from "./spawnClaude";
import type { ClaudeExecutable } from "./types";

type RunClaudeInput<ResponseSchema extends z.ZodType> = {
  prompt: string;
  responseSchema: ResponseSchema;
  workingDirectory: string;
  timeoutMilliseconds?: number;
  claudeExecutable?: ClaudeExecutable;
  // Lets Claude read and search the repository, read-only; without it Claude sees only the prompt.
  codeReadingLimits?: CodeReadingLimits;
  // Called with a short line each time Claude reads, searches or lists files, as it does it.
  onActivity?: (activityMessage: string) => void;
};

type AttemptOutcome<Response> =
  | { isValid: true; response: Response; costUsd: number }
  | { isValid: false; validationProblem: string; costUsd: number };

const claudeResultEnvelopeSchema = z.object({
  type: z.literal("result"),
  is_error: z.boolean(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number().optional(),
});

const claudeCallLimit = pLimit(MAXIMUM_PARALLEL_CLAUDE_CALLS);

// Validates the answer with zod; on invalid output retries once, showing Claude the validation error.
export async function runClaude<ResponseSchema extends z.ZodType>({
  prompt,
  responseSchema,
  workingDirectory,
  timeoutMilliseconds = DEFAULT_CLAUDE_TIMEOUT_MILLISECONDS,
  claudeExecutable = DEFAULT_CLAUDE_EXECUTABLE,
  codeReadingLimits,
  onActivity,
}: RunClaudeInput<ResponseSchema>) {
  const startedAt = Date.now();
  // The CLI's validator rejects zod's default draft 2020-12 "$schema" key.
  const { $schema: _draftUrl, ...jsonSchema } = z.toJSONSchema(responseSchema, {
    target: "draft-7",
    unrepresentable: "any",
  });
  const jsonSchemaText = JSON.stringify(jsonSchema);

  function runAttempt(attemptPrompt: string) {
    return claudeCallLimit(() =>
      runClaudeAttempt({
        attemptPrompt,
        responseSchema,
        jsonSchemaText,
        workingDirectory,
        timeoutMilliseconds,
        claudeExecutable,
        codeReadingLimits,
        onActivity,
      }),
    );
  }

  const firstAttempt = await runAttempt(prompt);
  if (firstAttempt.isValid) {
    return toRunResult(firstAttempt.response, firstAttempt.costUsd, 1, startedAt);
  }

  const retryAttempt = await runAttempt(buildRetryPrompt(prompt, firstAttempt.validationProblem));
  const totalCostUsd = firstAttempt.costUsd + retryAttempt.costUsd;
  if (retryAttempt.isValid) {
    return toRunResult(retryAttempt.response, totalCostUsd, 2, startedAt);
  }
  throw new ClaudeRunnerError(
    "invalid-output",
    `Claude's answer didn't match the expected format, even after a retry: ${retryAttempt.validationProblem}`,
  );
}

async function runClaudeAttempt<ResponseSchema extends z.ZodType>({
  attemptPrompt,
  responseSchema,
  jsonSchemaText,
  workingDirectory,
  timeoutMilliseconds,
  claudeExecutable,
  codeReadingLimits,
  onActivity,
}: {
  codeReadingLimits: CodeReadingLimits | undefined;
  onActivity: ((activityMessage: string) => void) | undefined;
  attemptPrompt: string;
  responseSchema: ResponseSchema;
  jsonSchemaText: string;
  workingDirectory: string;
  timeoutMilliseconds: number;
  claudeExecutable: ClaudeExecutable;
}): Promise<AttemptOutcome<z.infer<ResponseSchema>>> {
  const stdoutText = await spawnClaude({
    prompt: attemptPrompt,
    extraArguments: ["--json-schema", jsonSchemaText],
    codeReadingLimits,
    workingDirectory,
    timeoutMilliseconds,
    claudeExecutable,
    onOutputLine: onActivity
      ? (outputLine) => describeClaudeActivity(outputLine, workingDirectory).forEach((activityMessage) => onActivity(activityMessage))
      : undefined,
  });
  const resultEnvelope = parseResultEnvelope(stdoutText);
  const costUsd = resultEnvelope.total_cost_usd ?? 0;

  if (resultEnvelope.is_error) {
    const errorText = resultEnvelope.result ?? "unknown error";
    if (NOT_LOGGED_IN_PATTERN.test(errorText)) {
      throw new ClaudeRunnerError(
        "not-logged-in",
        `Claude Code isn't logged in (${errorText}). ${CLAUDE_LOGIN_HINT}`,
      );
    }
    throw new ClaudeRunnerError("call-failed", `Claude Code reported an error: ${errorText}`);
  }

  let answerJson: unknown;
  try {
    answerJson = resultEnvelope.structured_output ?? extractJsonFromText(resultEnvelope.result ?? "");
  } catch (extractionError) {
    return { isValid: false, validationProblem: (extractionError as Error).message, costUsd };
  }

  const parsedAnswer = responseSchema.safeParse(answerJson);
  if (!parsedAnswer.success) {
    return { isValid: false, validationProblem: z.prettifyError(parsedAnswer.error), costUsd };
  }
  return { isValid: true, response: parsedAnswer.data, costUsd };
}

// The JSON output is the envelope alone; the streamed output ends with it, after one line per message.
function parseResultEnvelope(stdoutText: string) {
  let envelopeJson: unknown;
  try {
    envelopeJson = JSON.parse(findResultLine(stdoutText));
  } catch {
    throw new ClaudeRunnerError(
      "call-failed",
      `Claude Code printed something that isn't JSON: ${stdoutText.trim().slice(0, 300)}`,
    );
  }
  const parsedEnvelope = claudeResultEnvelopeSchema.safeParse(envelopeJson);
  if (!parsedEnvelope.success) {
    throw new ClaudeRunnerError(
      "call-failed",
      "Claude Code's JSON output has an unexpected shape. Check that your Claude Code version supports --output-format json.",
    );
  }
  return parsedEnvelope.data;
}

function findResultLine(stdoutText: string) {
  const outputLines = stdoutText.split("\n").filter((outputLine) => outputLine.trim() !== "");
  if (outputLines.length <= 1) return stdoutText;
  for (const outputLine of outputLines.reverse()) {
    if (readLineType(outputLine) === "result") return outputLine;
  }
  return stdoutText;
}

function readLineType(outputLine: string) {
  try {
    const lineJson: unknown = JSON.parse(outputLine);
    return typeof lineJson === "object" && lineJson !== null && "type" in lineJson ? lineJson.type : undefined;
  } catch {
    return undefined;
  }
}

function buildRetryPrompt(originalPrompt: string, validationProblem: string) {
  return `${originalPrompt}

Your previous answer was invalid:
${validationProblem}

Answer again. Return only JSON that matches the schema, with no prose outside it.`;
}

function toRunResult<Response>(response: Response, costUsd: number, attemptCount: number, startedAt: number) {
  return { response, costUsd, attemptCount, durationMilliseconds: Date.now() - startedAt };
}
