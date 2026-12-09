import path from "node:path";

// import x from "a", export * from "a", import "a", import("a") and require("a").
const SCRIPT_IMPORT_PATTERNS = [
  /\bfrom\s+["'`]([^"'`\n]+)["'`]/g,
  /\bimport\s+["'`]([^"'`\n]+)["'`]/g,
  /\bimport\s*\(\s*["'`]([^"'`\n]+)["'`]\s*\)/g,
  /\brequire\s*\(\s*["'`]([^"'`\n]+)["'`]\s*\)/g,
];

// Python's "from .models import Team" and "from app.teams import models".
const PYTHON_IMPORT_PATTERN = /^\s*from\s+(\.*[\w.]*)\s+import\b/gm;

// A path alias such as "@/", "~/" or "#/" stands for a source folder whose name the specifier doesn't give.
const PATH_ALIAS_PREFIX_PATTERN = /^[@~#]\//;

function stripExtension(filePath: string) {
  return filePath.replace(/\.[^./]+$/, "");
}

// "..models.team" becomes "../models/team", "app.teams" becomes "app/teams".
function pythonModuleToPath(moduleName: string) {
  const leadingDots = moduleName.match(/^\.*/)?.[0].length ?? 0;
  const modulePath = moduleName.slice(leadingDots).replaceAll(".", "/");
  if (leadingDots === 0) return modulePath;
  const relativePrefix = leadingDots === 1 ? "./" : "../".repeat(leadingDots - 1);
  return `${relativePrefix}${modulePath}`;
}

// The changed file an import names, if it names one. Relative paths are resolved from the importing file; other
// specifiers match a changed file whose path ends with them ("@/teams/api" matches "web/src/teams/api.ts").
function resolveSpecifier(importingPath: string, specifier: string, changedPathByStem: ReadonlyMap<string, string>) {
  const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
  const stem = stripExtension(
    isRelative
      ? path.posix.normalize(path.posix.join(path.posix.dirname(importingPath), specifier))
      : specifier.replace(PATH_ALIAS_PREFIX_PATTERN, ""),
  ).replace(/\/$/, "");
  if (stem === "" || stem === ".") return undefined;

  const indexStems = [stem, `${stem}/index`, `${stem}/__init__`];
  for (const indexStem of indexStems) {
    const changedPath = changedPathByStem.get(indexStem);
    if (changedPath) return changedPath;
  }
  // A bare package name ("react") never names a changed file; a path inside the repository needs a folder in it.
  if (isRelative || !stem.includes("/")) return undefined;
  for (const [changedStem, changedPath] of changedPathByStem) {
    if (indexStems.some((indexStem) => changedStem.endsWith(`/${indexStem}`))) return changedPath;
  }
  return undefined;
}

function readSpecifiers(filePath: string, fileText: string) {
  if (filePath.endsWith(".py")) {
    return [...fileText.matchAll(PYTHON_IMPORT_PATTERN)].map((importMatch) => pythonModuleToPath(importMatch[1] ?? ""));
  }
  return SCRIPT_IMPORT_PATTERNS.flatMap((importPattern) => [...fileText.matchAll(importPattern)].map((importMatch) => importMatch[1] ?? ""));
}

// Which changed files each changed file imports, read from the files as they are now. No Claude call: it tells the
// batching which files belong together, at no cost.
export function findImportLinks(fileTextByPath: ReadonlyMap<string, string>): Map<string, string[]> {
  const changedPathByStem = new Map([...fileTextByPath.keys()].map((changedPath) => [stripExtension(changedPath), changedPath]));
  const importedPathsByPath = new Map<string, string[]>();
  fileTextByPath.forEach((fileText, importingPath) => {
    const importedPaths = new Set<string>();
    readSpecifiers(importingPath, fileText).forEach((specifier) => {
      const importedPath = specifier === "" ? undefined : resolveSpecifier(importingPath, specifier, changedPathByStem);
      if (importedPath && importedPath !== importingPath) importedPaths.add(importedPath);
    });
    if (importedPaths.size > 0) importedPathsByPath.set(importingPath, [...importedPaths].sort());
  });
  return importedPathsByPath;
}
