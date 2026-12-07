import { SNIPPET_ELLIPSIS_PATTERN } from "./constants";

// Drops one diff marker and evens out whitespace, so "+  const a =  1;" and "const a = 1;" compare equal.
function normalizeLine(line: string) {
  return line.replace(/^[+\- ]/, "").replace(/\s+/g, " ").trim();
}

// True when every snippet line appears, in order, within the diff's lines. Blank and "..." lines are skipped.
export function isSnippetInDiff(snippet: string, diffText: string) {
  const snippetLines = snippet
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter((snippetLine) => snippetLine !== "" && !SNIPPET_ELLIPSIS_PATTERN.test(snippetLine));
  if (snippetLines.length === 0) return false;

  const diffLines = diffText.split(/\r?\n/).map(normalizeLine);
  let nextDiffLineIndex = 0;
  // Taking the earliest match each time finds an in-order match whenever one exists.
  return snippetLines.every((snippetLine) => {
    while (nextDiffLineIndex < diffLines.length) {
      const diffLine = diffLines[nextDiffLineIndex] ?? "";
      nextDiffLineIndex += 1;
      if (diffLine.includes(snippetLine)) return true;
    }
    return false;
  });
}
