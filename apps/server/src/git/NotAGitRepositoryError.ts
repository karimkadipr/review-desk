export class NotAGitRepositoryError extends Error {
  constructor(requestedPath: string, problem = "is not inside a Git repository") {
    super(`${requestedPath} ${problem}. Pick a repository folder.`);
    this.name = "NotAGitRepositoryError";
  }
}
