import { describe, expect, it } from "vitest";
import { buildFileTree } from "../files/buildFileTree";
import { pairSplitRows, parseUnifiedDiff } from "./parseUnifiedDiff";

const diffText = [
  "diff --git a/src/a.ts b/src/a.ts",
  "index 1..2 100644",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -10,4 +10,5 @@ function main() {",
  " keep",
  "-old one",
  "-old two",
  "+new one",
  "+new two",
  "+new three",
  " tail",
  "\\ No newline at end of file",
  "",
].join("\n");

describe("parseUnifiedDiff", () => {
  it("numbers each side's lines from the hunk header and leaves out Git's header lines", () => {
    const [hunk] = parseUnifiedDiff(diffText);
    expect(hunk?.rangeText).toBe("@@ -10,4 +10,5 @@");
    expect(hunk?.sectionHeading).toBe("function main() {");
    expect(hunk?.rows.map((row) => [row.kind, row.oldLineNumber, row.newLineNumber, row.text])).toEqual([
      ["context", 10, 10, "keep"],
      ["deletion", 11, null, "old one"],
      ["deletion", 12, null, "old two"],
      ["addition", null, 11, "new one"],
      ["addition", null, 12, "new two"],
      ["addition", null, 13, "new three"],
      ["context", 13, 14, "tail"],
      ["note", null, null, "No newline at end of file"],
    ]);
  });

  it("sets deletions against the additions after them for the split view", () => {
    const splitRows = pairSplitRows(parseUnifiedDiff(diffText)[0]?.rows ?? []);
    expect(splitRows.map(({ oldRow, newRow }) => [oldRow?.text ?? null, newRow?.text ?? null])).toEqual([
      ["keep", "keep"],
      ["old one", "new one"],
      ["old two", "new two"],
      [null, "new three"],
      ["tail", "tail"],
      ["No newline at end of file", "No newline at end of file"],
    ]);
  });
});

describe("buildFileTree", () => {
  it("puts folders before files and merges folders that hold only one folder", () => {
    const fileTree = buildFileTree(
      ["apps/server/src/b.ts", "apps/server/src/a.ts", "apps/web/App.tsx", "README.md"],
      (filePath) => filePath,
    );
    expect(JSON.parse(JSON.stringify(fileTree, ["kind", "name", "children"]))).toEqual([
      {
        kind: "directory",
        name: "apps",
        children: [
          { kind: "directory", name: "server/src", children: [{ kind: "file", name: "a.ts" }, { kind: "file", name: "b.ts" }] },
          { kind: "directory", name: "web", children: [{ kind: "file", name: "App.tsx" }] },
        ],
      },
      { kind: "file", name: "README.md" },
    ]);
  });
});
