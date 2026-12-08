import { describe, expect, it } from "vitest";
import type { TriagedFile } from "@reviewdesk/shared";
import { selectPathsByScore } from "./selectPathsByScore";

function buildTriagedFile(path: string, score: number | null) {
  return { path, score } as TriagedFile;
}

describe("staging by score", () => {
  it("includes both ends of the range and never matches unscored files", () => {
    const triagedFiles = [
      buildTriagedFile("a.ts", 1),
      buildTriagedFile("b.ts", 4),
      buildTriagedFile("c.ts", 5),
      buildTriagedFile("d.ts", null),
      buildTriagedFile("e.ts", 10),
    ];
    expect(selectPathsByScore(triagedFiles, { lowestScore: 1, highestScore: 4 })).toEqual(["a.ts", "b.ts"]);
    expect(selectPathsByScore(triagedFiles, { lowestScore: 5, highestScore: 10 })).toEqual(["c.ts", "e.ts"]);
  });
});
