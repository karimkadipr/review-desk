import path from "node:path";

type ResolveRepositoryPathInput = {
  repositoryPathArgument: string | undefined;
  environment: NodeJS.ProcessEnv;
  currentWorkingDirectory: string;
};

// INIT_CWD is where pnpm/npx was invoked; package scripts otherwise run from the package folder.
export function resolveRepositoryPath({
  repositoryPathArgument,
  environment,
  currentWorkingDirectory,
}: ResolveRepositoryPathInput) {
  const requestedPath =
    repositoryPathArgument ??
    environment.REVIEWDESK_REPOSITORY_PATH ??
    environment.INIT_CWD ??
    currentWorkingDirectory;

  return path.resolve(currentWorkingDirectory, requestedPath);
}
