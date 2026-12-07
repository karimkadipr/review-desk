import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ClaudeConnectionTestResponse } from "@reviewdesk/shared";
import { runClaude } from "../claude/runClaude";
import type { ClaudeExecutable } from "../claude/types";

const CONNECTION_TEST_PROMPT = `This is a connection test from Reviewdesk, a local code review tool.
Reply with JSON of the form {"greeting": "<a friendly greeting of at most 8 words>"}.`;

const connectionTestAnswerSchema = z.object({
  greeting: z.string().min(1),
});

type RegisterClaudeRoutesOptions = {
  readRepositoryPath: () => string;
  claudeExecutable?: ClaudeExecutable;
};

export function registerClaudeRoutes(
  server: FastifyInstance,
  { readRepositoryPath, claudeExecutable }: RegisterClaudeRoutesOptions,
) {
  server.post("/api/claude/connection-test", async (): Promise<ClaudeConnectionTestResponse> => {
    const { response, attemptCount, durationMilliseconds, costUsd } = await runClaude({
      prompt: CONNECTION_TEST_PROMPT,
      responseSchema: connectionTestAnswerSchema,
      workingDirectory: readRepositoryPath(),
      claudeExecutable,
    });
    return { greeting: response.greeting, attemptCount, durationMilliseconds, costUsd };
  });
}
