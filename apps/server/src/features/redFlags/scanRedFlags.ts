import path from "node:path";
import type { RedFlag, RedFlagKind, RedFlagsResponse } from "@reviewdesk/shared";
import type { WorkingTreeChange } from "../../git/types";
import { LOCKFILE_FILE_NAMES } from "../learn/constants";
import {
  ASSERTION_PATTERN,
  CHECK_PATTERN,
  DEBUG_PATTERN,
  DEPENDENCY_MANIFEST_PATTERNS,
  MAXIMUM_EXCERPT_CHARACTERS,
  MAXIMUM_FLAGS_PER_KIND_PER_FILE,
  MAXIMUM_RED_FLAGS,
  NON_CODE_FILE_PATTERN,
  PLACEHOLDER_EXCEPTION_PATTERN,
  PLACEHOLDER_PATTERN,
  RED_FLAG_SEVERITIES,
  SAMPLE_DATA_FILE_PATTERN,
  SWALLOWED_ERROR_PATTERNS,
  TEST_FILE_PATTERN,
  TEST_SKIP_PATTERN,
  TYPE_CHECK_BYPASS_PATTERN,
  UNFINISHED_PATTERN,
} from "./constants";

export type DiffLine = { text: string; lineNumber: number; isRemoved: boolean };

const HUNK_HEADER_PATTERN = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

// The added and removed lines of a unified diff, each with its line number: in the new file for an added line, in
// the old file for a removed one.
export function readChangedLines(diffText: string): DiffLine[] {
  const changedLines: DiffLine[] = [];
  let oldLineNumber = 0;
  let newLineNumber = 0;
  let isInHunk = false;
  diffText.split("\n").forEach((diffLine) => {
    const hunkHeader = HUNK_HEADER_PATTERN.exec(diffLine);
    if (hunkHeader) {
      oldLineNumber = Number(hunkHeader[1]);
      newLineNumber = Number(hunkHeader[2]);
      isInHunk = true;
      return;
    }
    if (!isInHunk) return;
    if (diffLine.startsWith("+")) {
      changedLines.push({ text: diffLine.slice(1), lineNumber: newLineNumber, isRemoved: false });
      newLineNumber += 1;
    } else if (diffLine.startsWith("-")) {
      changedLines.push({ text: diffLine.slice(1), lineNumber: oldLineNumber, isRemoved: true });
      oldLineNumber += 1;
    } else if (diffLine.startsWith(" ") || diffLine === "") {
      oldLineNumber += 1;
      newLineNumber += 1;
    } else if (diffLine.startsWith("diff --git")) {
      isInHunk = false;
    }
  });
  return changedLines;
}

function shortenExcerpt(lineText: string) {
  const trimmedText = lineText.trim();
  return trimmedText.length > MAXIMUM_EXCERPT_CHARACTERS ? `${trimmedText.slice(0, MAXIMUM_EXCERPT_CHARACTERS - 1)}…` : trimmedText;
}

// A comment-only line: "TODO" belongs in one, but "any" or "fake" in one is prose.
function isCommentLine(lineText: string) {
  return /^\s*(\/\/|#|\*|\/\*|--|<!--)/.test(lineText);
}

function scanFile(workingTreeChange: WorkingTreeChange): RedFlag[] {
  const { path: filePath, diffText } = workingTreeChange;
  const isTestFile = TEST_FILE_PATTERN.test(filePath);
  const fileFlags: RedFlag[] = [];
  const flagCountByKind = new Map<RedFlagKind, number>();

  function addFlag(kind: RedFlagKind, diffLine: DiffLine | null, excerpt?: string) {
    const flagCount = flagCountByKind.get(kind) ?? 0;
    if (flagCount >= MAXIMUM_FLAGS_PER_KIND_PER_FILE) return;
    flagCountByKind.set(kind, flagCount + 1);
    fileFlags.push({
      kind,
      severity: RED_FLAG_SEVERITIES[kind],
      path: filePath,
      line: diffLine?.lineNumber ?? null,
      excerpt: excerpt ?? shortenExcerpt(diffLine?.text ?? ""),
      isRemovedLine: diffLine?.isRemoved ?? false,
    });
  }

  if (isTestFile && workingTreeChange.changeKind === "deleted") {
    addFlag("test-deleted", null, `Test file deleted (${workingTreeChange.deletions} lines)`);
    return fileFlags;
  }
  if (workingTreeChange.diffKind !== "text" || diffText === null) return fileFlags;

  const changedLines = readChangedLines(diffText);
  const addedLines = changedLines.filter((changedLine) => !changedLine.isRemoved);
  const removedLines = changedLines.filter((changedLine) => changedLine.isRemoved);

  const dependencyManifest = DEPENDENCY_MANIFEST_PATTERNS.find((manifest) => manifest.fileName.test(filePath));
  if (dependencyManifest) {
    const removedDependencyNames = new Set(removedLines.map((removedLine) => readDependencyName(removedLine.text)));
    addedLines
      .filter((addedLine) => dependencyManifest.line.test(addedLine.text))
      // A version bump removes and re-adds the same name: only new names count.
      .filter((addedLine) => !removedDependencyNames.has(readDependencyName(addedLine.text)))
      .forEach((addedLine) => addFlag("dependency-added", addedLine));
    return fileFlags;
  }
  if (NON_CODE_FILE_PATTERN.test(filePath)) return fileFlags;

  if (isTestFile) {
    addedLines.filter((addedLine) => TEST_SKIP_PATTERN.test(addedLine.text)).forEach((addedLine) => addFlag("test-skipped", addedLine));
    const removedAssertions = removedLines.filter((removedLine) => ASSERTION_PATTERN.test(removedLine.text));
    const addedAssertionCount = addedLines.filter((addedLine) => ASSERTION_PATTERN.test(addedLine.text)).length;
    if (removedAssertions.length > addedAssertionCount) {
      const lostCount = removedAssertions.length - addedAssertionCount;
      addFlag(
        "assertions-removed",
        removedAssertions[0] ?? null,
        `${lostCount} fewer ${lostCount === 1 ? "assertion" : "assertions"} (${removedAssertions.length} removed, ${addedAssertionCount} added). First removed: ${shortenExcerpt(removedAssertions[0]?.text ?? "")}`,
      );
    }
  } else {
    const addedCheckText = addedLines.filter((addedLine) => CHECK_PATTERN.test(addedLine.text)).map((addedLine) => addedLine.text);
    removedLines
      .filter((removedLine) => !isCommentLine(removedLine.text) && CHECK_PATTERN.test(removedLine.text))
      // Moved or reformatted, not removed: the same call is still added somewhere in the file.
      .filter((removedLine) => {
        const checkCall = CHECK_PATTERN.exec(removedLine.text)?.[0] ?? "";
        return !addedCheckText.some((addedText) => addedText.includes(checkCall));
      })
      .forEach((removedLine) => addFlag("check-removed", removedLine));
  }

  const isSampleDataFile = isTestFile || SAMPLE_DATA_FILE_PATTERN.test(filePath);
  addedLines.forEach((addedLine) => {
    const lineText = addedLine.text;
    const isComment = isCommentLine(lineText);
    if (UNFINISHED_PATTERN.test(lineText)) addFlag("unfinished", addedLine);
    if (isComment) return;
    if (SWALLOWED_ERROR_PATTERNS.some((swallowedErrorPattern) => swallowedErrorPattern.test(lineText))) {
      addFlag("error-swallowed", addedLine);
    }
    if (TYPE_CHECK_BYPASS_PATTERN.test(lineText)) addFlag("type-check-bypassed", addedLine);
    if (!isSampleDataFile && PLACEHOLDER_PATTERN.test(lineText) && !PLACEHOLDER_EXCEPTION_PATTERN.test(lineText)) {
      addFlag("placeholder-data", addedLine);
    }
    if (!isTestFile && DEBUG_PATTERN.test(lineText)) addFlag("debug-left", addedLine);
  });
  // A comment-only TODO still counts; "eslint-disable" lives in comments too.
  addedLines
    .filter((addedLine) => isCommentLine(addedLine.text) && /eslint-disable|@ts-(ignore|nocheck|expect-error)|biome-ignore/.test(addedLine.text))
    .forEach((addedLine) => addFlag("type-check-bypassed", addedLine));

  return fileFlags;
}

function readDependencyName(lineText: string) {
  return (/^\s*"?([@\w./-]+)/.exec(lineText)?.[1] ?? lineText).toLowerCase();
}

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

// Looks through the branch's diff for the shortcuts that make unfinished work look done. Pattern matching only: it
// is fast and free, and its findings are things to look at, not verdicts.
export function scanRedFlags(branchChanges: readonly WorkingTreeChange[]): RedFlagsResponse {
  const scannedChanges = branchChanges.filter(
    (branchChange) => !LOCKFILE_FILE_NAMES.has(path.posix.basename(branchChange.path)),
  );
  const allFlags = scannedChanges
    .flatMap(scanFile)
    .sort(
      (firstFlag, secondFlag) =>
        SEVERITY_ORDER[firstFlag.severity] - SEVERITY_ORDER[secondFlag.severity] ||
        firstFlag.path.localeCompare(secondFlag.path) ||
        (firstFlag.line ?? 0) - (secondFlag.line ?? 0),
    );
  return {
    redFlags: allFlags.slice(0, MAXIMUM_RED_FLAGS),
    scannedFileCount: scannedChanges.length,
    isTruncated: allFlags.length > MAXIMUM_RED_FLAGS,
  };
}
