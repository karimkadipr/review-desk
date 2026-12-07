// git's fixed hash of the empty tree: the diff base for a repository with no commits yet.
export const EMPTY_TREE_HASH = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

export const SECRET_PATH_PATTERNS = [
  "**/.env*",
  "**/*.pem",
  "**/*.key",
  "**/*.p12",
  "**/*.pfx",
  "**/id_rsa*",
  "**/id_ed25519*",
];

export const MAXIMUM_DIFF_CHARACTERS = 1_000_000;

export const MAXIMUM_UNTRACKED_FILE_BYTES = 1_000_000;

export const PATHS_PER_GIT_CALL = 100;

// Windows caps a command line near 32k characters; long paths (and renames, which pass two) must not reach it.
export const MAXIMUM_PATHSPEC_CHARACTERS_PER_GIT_CALL = 16_000;

// git's own heuristic: a NUL byte in the first 8000 bytes means binary.
export const BINARY_DETECTION_BYTE_COUNT = 8000;
