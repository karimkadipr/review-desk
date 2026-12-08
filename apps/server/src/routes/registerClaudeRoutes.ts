import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { ClaudeAccountResponse, ClaudeConnectionTestResponse } from "@reviewdesk/shared";
import { DEFAULT_CLAUDE_EXECUTABLE } from "../claude/constants";
import { readClaudeAccount } from "../claude/readClaudeAccount";
import { runClaude } from "../claude/runClaude";
import type { ClaudeExecutable } from "../claude/types";

const CONNECTION_TEST_PROMPT = `This is a connection test from Reviewdesk, a local code review tool.
Reply with JSON of the form {"greeting": "<a friendly greeting of at most 8 words>"}.`;

// The login rarely changes while the app is open; a minute saves starting the CLI on every focus.
const CLAUDE_ACCOUNT_CACHE_MILLISECONDS = 60_000;

const accountQuerySchema = z.object({ refresh: z.string().optional() });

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
  let cachedAccount: { account: ClaudeAccountResponse; readAt: number } | undefined;
  // ?refresh=1 skips the cache, after the developer switched accounts in a terminal.
  server.get("/api/claude/account", async (request): Promise<ClaudeAccountResponse> => {
    const isRefresh = accountQuerySchema.parse(request.query).refresh !== undefined;
    if (!isRefresh && cachedAccount && Date.now() - cachedAccount.readAt < CLAUDE_ACCOUNT_CACHE_MILLISECONDS) {
      return cachedAccount.account;
    }
    const account = await readClaudeAccount(claudeExecutable ?? DEFAULT_CLAUDE_EXECUTABLE);
    cachedAccount = { account, readAt: Date.now() };
    return account;
  });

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
