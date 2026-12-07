import { CLAUDE_MODEL_ENVIRONMENT_VARIABLE, CLAUDE_MODEL_NAME_PATTERN } from "./claude/constants";

type ParsedCommandLineArguments = {
  repositoryPathArgument: string | undefined;
  isBrowserOpeningDisabled: boolean;
  requestedPort: number | undefined;
  requestedModelName: string | undefined;
};

const USAGE_TEXT = "Usage: reviewdesk [repository-path] [--port <number>] [--model <name>] [--no-open]";

export function parseCommandLineArguments(commandLineArguments: string[]): ParsedCommandLineArguments {
  const positionalArguments: string[] = [];
  let isBrowserOpeningDisabled = false;
  let requestedPort: number | undefined;
  let requestedModelName: string | undefined;

  for (let argumentIndex = 0; argumentIndex < commandLineArguments.length; argumentIndex += 1) {
    const commandLineArgument = commandLineArguments[argumentIndex] ?? "";
    if (commandLineArgument === "--no-open") {
      isBrowserOpeningDisabled = true;
    } else if (commandLineArgument === "--port") {
      argumentIndex += 1;
      requestedPort = parsePort(commandLineArguments[argumentIndex]);
    } else if (commandLineArgument === "--model") {
      argumentIndex += 1;
      requestedModelName = parseModelName(commandLineArguments[argumentIndex], "--model");
    } else if (commandLineArgument.startsWith("--")) {
      throw new Error(`Unknown option ${commandLineArgument}. ${USAGE_TEXT}`);
    } else {
      positionalArguments.push(commandLineArgument);
    }
  }

  return { repositoryPathArgument: positionalArguments[0], isBrowserOpeningDisabled, requestedPort, requestedModelName };
}

// --model wins over REVIEWDESK_MODEL; neither means Claude Code's own default model.
export function resolveClaudeModelName(
  requestedModelName: string | undefined,
  environment: Record<string, string | undefined>,
): string | undefined {
  if (requestedModelName !== undefined) return requestedModelName;
  const environmentModelName = environment[CLAUDE_MODEL_ENVIRONMENT_VARIABLE]?.trim();
  // An empty variable (e.g. `REVIEWDESK_MODEL= npx reviewdesk`) means "not set", not an invalid name.
  if (!environmentModelName) return undefined;
  return parseModelName(environmentModelName, CLAUDE_MODEL_ENVIRONMENT_VARIABLE);
}

function parsePort(portArgument: string | undefined) {
  const port = Number(portArgument);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`--port needs a number between 1 and 65535, got "${portArgument ?? ""}".`);
  }
  return port;
}

function parseModelName(modelNameArgument: string | undefined, sourceName: string) {
  if (modelNameArgument === undefined || !CLAUDE_MODEL_NAME_PATTERN.test(modelNameArgument)) {
    throw new Error(
      `${sourceName} needs a Claude model alias or name such as sonnet or claude-sonnet-5-0, got "${modelNameArgument ?? ""}".`,
    );
  }
  return modelNameArgument;
}
