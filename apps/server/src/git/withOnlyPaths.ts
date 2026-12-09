// Limits a git command to some files. --literal-pathspecs keeps a path with "*" or "[" from being read as a pattern.
export function withOnlyPaths(gitArguments: readonly string[], onlyPaths: readonly string[] | undefined): string[] {
  if (onlyPaths === undefined) return [...gitArguments];
  return ["--literal-pathspecs", ...gitArguments, "--", ...onlyPaths];
}
