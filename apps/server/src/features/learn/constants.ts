// Batches ask for long explanations, so they take longer than the runner's 120 s default.
export const LEARN_CALL_TIMEOUT_MILLISECONDS = 300_000;

// Each manifest diff is cut to this size; past the total, further manifests are sent as ordinary files.
export const MAXIMUM_MANIFEST_DIFF_CHARACTERS = 5_000;

export const MAXIMUM_TOTAL_MANIFEST_CHARACTERS = 12_000;

// Matched on the file name. Their diffs show which libraries a change adds.
export const DEPENDENCY_MANIFEST_FILE_NAMES = new Set([
  "package.json",
  "deno.json",
  "requirements.txt",
  "requirements-dev.txt",
  "pyproject.toml",
  "Pipfile",
  "setup.cfg",
  "Cargo.toml",
  "go.mod",
  "Gemfile",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "composer.json",
  "Package.swift",
  "pubspec.yaml",
  "mix.exs",
]);

export const DEPENDENCY_MANIFEST_FILE_PATTERN = /\.(csproj|fsproj|vbproj)$/;

// Never sent: long, noisy, and the manifest already shows what was added.
export const LOCKFILE_FILE_NAMES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "Cargo.lock",
  "poetry.lock",
  "Pipfile.lock",
  "uv.lock",
  "Gemfile.lock",
  "composer.lock",
  "go.sum",
  "packages.lock.json",
  "Package.resolved",
  "pubspec.lock",
  "mix.lock",
]);

// Lines a snippet may use to mark skipped code.
export const SNIPPET_ELLIPSIS_PATTERN = /^(\/\/|#|--?|\/\*)?\s*(\.\.\.|…)\s*(\*\/)?$/;
