import { describe, expect, it } from "vitest";
import type { WorkingTreeChange } from "../../git/types";
import { readChangedLines, scanRedFlags } from "./scanRedFlags";

function buildChange(filePath: string, diffText: string, overrides: Partial<WorkingTreeChange> = {}): WorkingTreeChange {
  return {
    path: filePath,
    previousPath: null,
    changeKind: "modified",
    diffKind: "text",
    additions: 0,
    deletions: 0,
    diffHash: "hash",
    stagingState: "unstaged",
    diffText,
    ...overrides,
  };
}

function buildDiff(filePath: string, hunkLines: readonly string[], startLine = 10) {
  return [`diff --git a/${filePath} b/${filePath}`, `--- a/${filePath}`, `+++ b/${filePath}`, `@@ -${startLine},5 +${startLine},5 @@`, ...hunkLines].join("\n");
}

describe("readChangedLines", () => {
  it("numbers added lines in the new file and removed lines in the old one", () => {
    const changedLines = readChangedLines(buildDiff("a.ts", [" same", "-old line", "+new line", "+second new", " same"]));
    expect(changedLines).toEqual([
      { text: "old line", lineNumber: 11, isRemoved: true },
      { text: "new line", lineNumber: 11, isRemoved: false },
      { text: "second new", lineNumber: 12, isRemoved: false },
    ]);
  });
});

describe("scanRedFlags", () => {
  it("flags skipped tests and lost assertions in test files", () => {
    const { redFlags } = scanRedFlags([
      buildChange(
        "src/risk.test.ts",
        buildDiff("src/risk.test.ts", ["+it.skip('scores an empty form', () => {", "-  expect(score).toBe(0);", "-  expect(saved).toBe(true);", "+  expect(score).toBeDefined();"]),
      ),
    ]);
    expect(redFlags.map((redFlag) => redFlag.kind).sort()).toEqual(["assertions-removed", "test-skipped"]);
    expect(redFlags.every((redFlag) => redFlag.severity === "high")).toBe(true);
  });

  it("flags a deleted test file", () => {
    const { redFlags } = scanRedFlags([buildChange("tests/test_risk.py", "", { changeKind: "deleted", deletions: 40, diffKind: "text" })]);
    expect(redFlags).toMatchObject([{ kind: "test-deleted", line: null }]);
  });

  it("flags a removed auth check, but not one that was only moved", () => {
    const { redFlags } = scanRedFlags([
      buildChange("api/routes/risk.ts", buildDiff("api/routes/risk.ts", ["-router.post('/risk', requireRole('manager'), saveRisk)", "+router.post('/risk', saveRisk)"])),
      buildChange("api/routes/site.ts", buildDiff("api/routes/site.ts", ["-  requireAuth(request);", "+  if (ready) requireAuth(request);"])),
    ]);
    expect(redFlags).toMatchObject([{ kind: "check-removed", path: "api/routes/risk.ts", isRemovedLine: true }]);
  });

  it("flags shortcuts in added code and ignores comments and docs", () => {
    const { redFlags } = scanRedFlags([
      buildChange(
        "src/risk.ts",
        buildDiff("src/risk.ts", [
          "+const answers = response as any;",
          "+try { save() } catch {}",
          "+// TODO: handle the empty form",
          "+console.log(answers);",
          "+const ownerEmail = 'test@test.com';",
          "+// this can be any value",
          "+<input placeholder=\"Site name\" />",
        ]),
      ),
      buildChange("README.md", buildDiff("README.md", ["+Pass any value. TODO later."])),
    ]);
    expect(redFlags.map((redFlag) => redFlag.kind).sort()).toEqual([
      "debug-left",
      "error-swallowed",
      "placeholder-data",
      "type-check-bypassed",
      "unfinished",
    ]);
  });

  it("flags new dependencies but not version bumps", () => {
    const { redFlags } = scanRedFlags([
      buildChange("package.json", buildDiff("package.json", ['-    "zod": "^3.0.0",', '+    "zod": "^4.0.0",', '+    "left-pad": "^1.3.0",'])),
    ]);
    expect(redFlags).toMatchObject([{ kind: "dependency-added", excerpt: '"left-pad": "^1.3.0",' }]);
  });
});
