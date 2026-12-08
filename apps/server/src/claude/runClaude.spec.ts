import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";
import { ClaudeRunnerError } from "./ClaudeRunnerError";
import { runClaude } from "./runClaude";

const greetingSchema = z.object({ greeting: z.string().min(1) });

function runFakeClaude(scenario: string, timeoutMilliseconds?: number, modelName?: string) {
  return runClaude({
    prompt: "Say hello as JSON.",
    responseSchema: greetingSchema,
    workingDirectory: tmpdir(),
    timeoutMilliseconds,
    claudeExecutable: { ...createFakeClaudeExecutable(scenario), modelName },
  });
}

async function readFakeClaudeArguments(modelName?: string) {
  const runResult = await runFakeClaude("echo-invocation", undefined, modelName);
  return (JSON.parse(runResult.response.greeting) as { claudeArguments: string[] }).claudeArguments;
}

async function expectFailureKind(runPromise: Promise<unknown>, failureKind: ClaudeRunnerError["failureKind"]) {
  const runError = await runPromise.then(
    () => undefined,
    (rejection: unknown) => rejection,
  );
  expect(runError).toBeInstanceOf(ClaudeRunnerError);
  expect((runError as ClaudeRunnerError).failureKind).toBe(failureKind);
  return runError as ClaudeRunnerError;
}

describe("runClaude", { timeout: 20_000 }, () => {
  it("returns the validated structured output with cost and attempt count", async () => {
    const runResult = await runFakeClaude("structured-output");

    expect(runResult.response).toEqual({ greeting: "Hello" });
    expect(runResult.attemptCount).toBe(1);
    expect(runResult.costUsd).toBeCloseTo(0.01);
  });

  it("sends the prompt on stdin with no tools and the JSON schema as arguments", async () => {
    const runResult = await runFakeClaude("echo-invocation");
    const invocation = JSON.parse(runResult.response.greeting) as { prompt: string; claudeArguments: string[] };

    expect(invocation.prompt).toBe("Say hello as JSON.");
    expect(invocation.claudeArguments).toEqual(
      expect.arrayContaining(["-p", "--output-format", "json", "--no-session-persistence", "--json-schema"]),
    );
    const toolsArgumentIndex = invocation.claudeArguments.indexOf("--tools");
    expect(invocation.claudeArguments[toolsArgumentIndex + 1]).toBe("");
    const jsonSchemaText = invocation.claudeArguments[invocation.claudeArguments.indexOf("--json-schema") + 1] ?? "";
    expect(JSON.parse(jsonSchemaText)).toMatchObject({ type: "object", required: ["greeting"] });
    expect(JSON.parse(jsonSchemaText)).not.toHaveProperty("$schema");
  });

  it("with an activity listener, streams the output and reports each read, search and listing as it happens", async () => {
    const workingDirectory = tmpdir();
    const activityMessages: string[] = [];
    const runResult = await runClaude({
      prompt: "Say hello as JSON.",
      responseSchema: greetingSchema,
      workingDirectory,
      claudeExecutable: createFakeClaudeExecutable("structured-output"),
      onActivity: (activityMessage) => activityMessages.push(activityMessage),
    });

    expect(runResult.response).toEqual({ greeting: "Hello" });
    expect(activityMessages).toEqual([
      "Reading src/index.ts",
      'Searching for "export const" in src',
      "Listing files matching **/*.test.ts",
    ]);
  });

  it("passes --model only when a model is chosen", async () => {
    const argumentsWithModel = await readFakeClaudeArguments("sonnet");
    expect(argumentsWithModel[argumentsWithModel.indexOf("--model") + 1]).toBe("sonnet");

    expect(await readFakeClaudeArguments()).not.toContain("--model");
  });

  it("extracts JSON from a fenced text answer when there is no structured output", async () => {
    expect((await runFakeClaude("fenced-text")).response).toEqual({ greeting: "Hello from a fence" });
  });

  it("retries once with the validation error, then succeeds", async () => {
    const runResult = await runFakeClaude("invalid-then-valid");

    expect(runResult.response).toEqual({ greeting: "Fixed on retry" });
    expect(runResult.attemptCount).toBe(2);
    expect(runResult.costUsd).toBeCloseTo(0.02);
  });

  it("gives up with invalid-output after one retry", async () => {
    const runError = await expectFailureKind(runFakeClaude("always-invalid"), "invalid-output");
    expect(runError.message).toContain("even after a retry");
  });

  it("reports a logged-out CLI as not-logged-in", async () => {
    await expectFailureKind(runFakeClaude("not-logged-in"), "not-logged-in");
  });

  it("reports output that isn't a JSON envelope as call-failed", async () => {
    await expectFailureKind(runFakeClaude("not-json"), "call-failed");
  });

  it("reports a missing CLI as not-installed", async () => {
    const runPromise = runClaude({
      prompt: "hello",
      responseSchema: greetingSchema,
      workingDirectory: tmpdir(),
      claudeExecutable: { command: "reviewdesk-no-such-claude-command", leadingArguments: [] },
    });
    const runError = await expectFailureKind(runPromise, "not-installed");
    expect(runError.message).toContain("run `claude` once");
  });

  it("kills a call that runs past the timeout", async () => {
    const startedAt = Date.now();
    await expectFailureKind(runFakeClaude("hang", 1_000), "timed-out");
    expect(Date.now() - startedAt).toBeLessThan(10_000);
  });
});
