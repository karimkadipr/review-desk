import { describe, expect, it } from "vitest";
import { findTargetLines } from "./FileViewerDrawer";

const fileLines = ["import { db } from './db';", "", "export async function loader({ params }) {", "  const risk = await db.risk.find(params.id);", "", "  return { risk };", "}"];

describe("findTargetLines", () => {
  it("finds a snippet whatever its indentation, across blank lines in the file", () => {
    expect(findTargetLines(fileLines, { snippet: "const risk = await db.risk.find(params.id);\nreturn { risk };" })).toEqual({
      firstLine: 4,
      lastLine: 6,
    });
  });

  it("falls back to the line given when the snippet isn't there, and gives undefined for neither", () => {
    expect(findTargetLines(fileLines, { snippet: "deleteRisk();", line: 3 })).toEqual({ firstLine: 3, lastLine: 3 });
    expect(findTargetLines(fileLines, { snippet: "deleteRisk();" })).toBeUndefined();
    expect(findTargetLines(fileLines, { line: 99 })).toBeUndefined();
  });
});
