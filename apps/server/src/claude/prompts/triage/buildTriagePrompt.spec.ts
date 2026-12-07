import { describe, expect, it } from "vitest";
import { buildTriagePrompt } from "./buildTriagePrompt";
import { TRIAGE_SCORING_GUIDE } from "./constants";

const modifiedFile = {
  path: "src/payments/charge.ts",
  previousPath: null,
  changeKind: "modified" as const,
  additions: 3,
  deletions: 1,
  diffText: "@@ -1 +1,3 @@\n-old\n+new\n+more\n+lines",
  isDiffTruncated: false,
  originalDiffCharacterCount: 34,
};

const renamedTruncatedFile = {
  path: "src/utils/format.ts",
  previousPath: "src/helpers.ts",
  changeKind: "renamed" as const,
  additions: 900,
  deletions: 0,
  diffText: "@@ -0,0 +1,900 @@\n+line\n",
  isDiffTruncated: true,
  originalDiffCharacterCount: 52_000,
};

describe("buildTriagePrompt", () => {
  const prompt = buildTriagePrompt([modifiedFile, renamedTruncatedFile]);

  it("contains the scoring guide verbatim and asks for every file in order", () => {
    expect(prompt).toContain(TRIAGE_SCORING_GUIDE);
    expect(prompt).toContain("Include every file listed, in the same order.");
    expect(prompt).toContain('"watchFor": string[]');
  });

  it("writes one header per file with status, rename source and line counts", () => {
    expect(prompt).toContain("--- FILE: src/payments/charge.ts (modified, +3 -1) ---\n@@ -1 +1,3 @@");
    expect(prompt).toContain("--- FILE: src/utils/format.ts (renamed, from src/helpers.ts, +900 -0) ---");
    expect(prompt.indexOf("src/payments/charge.ts")).toBeLessThan(prompt.indexOf("src/utils/format.ts"));
  });

  it("ends a diff without a final newline cleanly and flags truncation", () => {
    expect(prompt).toContain("+lines\n--- FILE: src/utils/format.ts");
    expect(prompt).toContain("[diff truncated: showing the first 24 of 52000 characters]\n</files>");
  });
});
