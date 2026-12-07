import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveRepositoryPath } from "./resolveRepositoryPath";

const currentWorkingDirectory = path.resolve("/work/reviewdesk/apps/server");

describe("resolveRepositoryPath", () => {
  it("prefers the command-line argument, resolved against the working directory", () => {
    const repositoryPath = resolveRepositoryPath({
      repositoryPathArgument: "../other-repo",
      environment: { REVIEWDESK_REPOSITORY_PATH: "/ignored", INIT_CWD: "/ignored" },
      currentWorkingDirectory,
    });

    expect(repositoryPath).toBe(path.resolve("/work/reviewdesk/apps/other-repo"));
  });

  it("falls back to REVIEWDESK_REPOSITORY_PATH, then INIT_CWD", () => {
    expect(
      resolveRepositoryPath({
        repositoryPathArgument: undefined,
        environment: { REVIEWDESK_REPOSITORY_PATH: "/repos/a", INIT_CWD: "/repos/b" },
        currentWorkingDirectory,
      }),
    ).toBe(path.resolve("/repos/a"));

    expect(
      resolveRepositoryPath({
        repositoryPathArgument: undefined,
        environment: { INIT_CWD: "/repos/b" },
        currentWorkingDirectory,
      }),
    ).toBe(path.resolve("/repos/b"));
  });

  it("uses the working directory when nothing else is given", () => {
    expect(
      resolveRepositoryPath({ repositoryPathArgument: undefined, environment: {}, currentWorkingDirectory }),
    ).toBe(currentWorkingDirectory);
  });
});
