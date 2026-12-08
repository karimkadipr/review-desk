import { describe, expect, it } from "vitest";
import { keepBranchRecords } from "./keepBranchRecords";

describe("keepBranchRecords", () => {
  it("drops records written on another branch and keeps the ones that don't say", () => {
    const sessionText = [
      JSON.stringify({ type: "user", gitBranch: "feature", message: { content: "kept" } }),
      JSON.stringify({ type: "user", gitBranch: "staging", message: { content: "dropped" } }),
      JSON.stringify({ type: "ai-title", aiTitle: "kept, no branch" }),
      // The message mentions a gitBranch field before the record's own one: the record's own field decides.
      JSON.stringify({ type: "user", message: { content: '"gitBranch":"feature"' }, gitBranch: "staging" }),
      "not json",
    ].join("\n");

    const keptLines = keepBranchRecords(sessionText, "feature").split("\n");
    expect(keptLines).toHaveLength(3);
    expect(keptLines.join("\n")).not.toContain("dropped");
    expect(keptLines.join("\n")).not.toContain('"gitBranch":"staging"');
  });

  it("keeps everything when there is no branch to match", () => {
    const sessionText = JSON.stringify({ type: "user", gitBranch: "staging", message: { content: "kept" } });
    expect(keepBranchRecords(sessionText, null)).toBe(sessionText);
  });
});
