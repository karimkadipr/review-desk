import { describe, expect, it } from "vitest";
import { parseCommandLineArguments, resolveClaudeModelName } from "./parseCommandLineArguments";

describe("parseCommandLineArguments", () => {
  it("reads the repository path, port, model and --no-open in any order", () => {
    expect(parseCommandLineArguments(["--no-open", "../repo", "--model", "sonnet", "--port", "5000"])).toEqual({
      repositoryPathArgument: "../repo",
      isBrowserOpeningDisabled: true,
      requestedPort: 5000,
      requestedModelName: "sonnet",
    });
  });

  it("defaults to no path, no port, no model and opening the browser", () => {
    expect(parseCommandLineArguments([])).toEqual({
      repositoryPathArgument: undefined,
      isBrowserOpeningDisabled: false,
      requestedPort: undefined,
      requestedModelName: undefined,
    });
  });

  it("accepts full model names and provider ids", () => {
    for (const modelName of ["claude-opus-5-5[1m]", "us.anthropic.claude-sonnet-5-0-v1:0", "claude-haiku-4-5@20251001"]) {
      expect(parseCommandLineArguments(["--model", modelName]).requestedModelName).toBe(modelName);
    }
  });

  it("rejects unknown options, invalid ports and invalid model names", () => {
    expect(() => parseCommandLineArguments(["--verbose"])).toThrow("Unknown option --verbose");
    expect(() => parseCommandLineArguments(["--port", "abc"])).toThrow("--port needs a number");
    expect(() => parseCommandLineArguments(["--port"])).toThrow("--port needs a number");
    expect(() => parseCommandLineArguments(["--model"])).toThrow("--model needs a Claude model");
    expect(() => parseCommandLineArguments(["--model", "--no-open"])).toThrow("--model needs a Claude model");
    expect(() => parseCommandLineArguments(["--model", "sonnet & calc"])).toThrow("--model needs a Claude model");
  });
});

describe("resolveClaudeModelName", () => {
  it("prefers --model over REVIEWDESK_MODEL", () => {
    expect(resolveClaudeModelName("haiku", { REVIEWDESK_MODEL: "sonnet" })).toBe("haiku");
  });

  it("falls back to REVIEWDESK_MODEL, treating an empty value as unset", () => {
    expect(resolveClaudeModelName(undefined, { REVIEWDESK_MODEL: " sonnet " })).toBe("sonnet");
    expect(resolveClaudeModelName(undefined, { REVIEWDESK_MODEL: "" })).toBeUndefined();
    expect(resolveClaudeModelName(undefined, {})).toBeUndefined();
  });

  it("rejects an invalid REVIEWDESK_MODEL", () => {
    expect(() => resolveClaudeModelName(undefined, { REVIEWDESK_MODEL: "a|b" })).toThrow("REVIEWDESK_MODEL needs");
  });
});
