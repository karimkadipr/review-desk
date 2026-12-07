import { describe, expect, it } from "vitest";
import { groupFilesIntoBatches } from "./groupFilesIntoBatches";
import { truncateDiffText } from "./truncateDiffText";

function createFile(path: string, diffCharacterCount: number) {
  return { path, diffText: "x".repeat(diffCharacterCount) };
}

describe("truncateDiffText", () => {
  it("leaves a short diff alone", () => {
    expect(truncateDiffText("+a\n-b\n", 100)).toEqual({
      diffText: "+a\n-b\n",
      isDiffTruncated: false,
      originalDiffCharacterCount: 6,
    });
  });

  it("cuts at the last line break before the limit", () => {
    const diffText = "+first line\n+second line\n+third line\n";
    const truncatedDiff = truncateDiffText(diffText, 30);
    expect(truncatedDiff).toEqual({
      diffText: "+first line\n+second line\n",
      isDiffTruncated: true,
      originalDiffCharacterCount: diffText.length,
    });
  });

  it("cuts mid-line when a single line is longer than the limit", () => {
    expect(truncateDiffText("x".repeat(50), 20).diffText).toHaveLength(20);
  });
});

describe("groupFilesIntoBatches", () => {
  it("returns no batches for no files", () => {
    expect(groupFilesIntoBatches([])).toEqual([]);
  });

  it("fills batches up to the character budget, in order", () => {
    const files = [createFile("a.ts", 46), createFile("b.ts", 46), createFile("c.ts", 46)];
    const batches = groupFilesIntoBatches(files, { batchCharacterBudget: 100 });
    expect(batches.map((batch) => batch.map((file) => file.path))).toEqual([["a.ts", "b.ts"], ["c.ts"]]);
  });

  it("gives an oversized file its own batch instead of dropping it", () => {
    const files = [createFile("small.ts", 10), createFile("huge.ts", 500), createFile("tiny.ts", 10)];
    const batches = groupFilesIntoBatches(files, { batchCharacterBudget: 100 });
    expect(batches.map((batch) => batch.map((file) => file.path))).toEqual([["small.ts"], ["huge.ts"], ["tiny.ts"]]);
  });

  it("caps the number of files per batch", () => {
    const files = Array.from({ length: 60 }, (_, fileIndex) => createFile(`file-${fileIndex}.ts`, 1));
    const batches = groupFilesIntoBatches(files);
    expect(batches.map((batch) => batch.length)).toEqual([25, 25, 10]);
    expect(batches.flat()).toEqual(files);
  });
});
