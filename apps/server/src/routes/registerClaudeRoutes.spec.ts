import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { apiErrorResponseSchema, claudeAccountResponseSchema, claudeConnectionTestResponseSchema } from "@reviewdesk/shared";
import { createServer } from "../createServer";
import { createFakeClaudeExecutable } from "../testing/createFakeClaudeExecutable";

describe("POST /api/claude/connection-test", { timeout: 20_000 }, () => {
  it("returns Claude's parsed greeting", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("structured-output"),
    });

    const testResponse = await server.inject({ method: "POST", url: "/api/claude/connection-test" });

    expect(testResponse.statusCode).toBe(200);
    expect(claudeConnectionTestResponseSchema.parse(testResponse.json())).toMatchObject({
      greeting: "Hello",
      attemptCount: 1,
    });
  });

  it("passes the server's model choice to Claude Code", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("echo-invocation"),
      claudeModelName: "haiku",
    });

    const testResponse = await server.inject({ method: "POST", url: "/api/claude/connection-test" });

    const { greeting } = claudeConnectionTestResponseSchema.parse(testResponse.json());
    const { claudeArguments } = JSON.parse(greeting) as { claudeArguments: string[] };
    expect(claudeArguments[claudeArguments.indexOf("--model") + 1]).toBe("haiku");
  });

  it("answers 502 with the fix when Claude Code is logged out", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("not-logged-in"),
    });

    const testResponse = await server.inject({ method: "POST", url: "/api/claude/connection-test" });

    expect(testResponse.statusCode).toBe(502);
    expect(apiErrorResponseSchema.parse(testResponse.json()).message).toContain("run `claude` once");
  });
});

describe("GET /api/claude/account", { timeout: 20_000 }, () => {
  it("names the account Claude Code is signed in with", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("account-signed-in"),
    });

    const accountResponse = await server.inject({ method: "GET", url: "/api/claude/account" });

    expect(accountResponse.statusCode).toBe(200);
    expect(claudeAccountResponseSchema.parse(accountResponse.json())).toEqual({
      status: "signed-in",
      authMethod: "claude.ai",
      email: "dev@example.com",
      organizationName: "Example Org",
      planName: "Max 20x",
      configDirectory: "/home/dev/.claude",
    });
  });

  it("says so when Claude Code is signed out", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("account-signed-out"),
    });

    const accountResponse = await server.inject({ method: "GET", url: "/api/claude/account" });

    expect(claudeAccountResponseSchema.parse(accountResponse.json())).toEqual({ status: "signed-out", configDirectory: null });
  });

  it("explains when Claude Code can't report its login", async () => {
    const server = await createServer({
      repositoryPath: tmpdir(),
      logLevel: "silent",
      claudeExecutable: createFakeClaudeExecutable("not-json"),
    });

    const accountResponse = await server.inject({ method: "GET", url: "/api/claude/account" });

    expect(claudeAccountResponseSchema.parse(accountResponse.json())).toMatchObject({ status: "unknown" });
  });
});
