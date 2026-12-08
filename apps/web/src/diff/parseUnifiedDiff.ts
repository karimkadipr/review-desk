export type DiffRowKind = "addition" | "deletion" | "context" | "note";

export type DiffRow = {
  kind: DiffRowKind;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  // Without the leading "+", "-" or " ".
  text: string;
};

export type DiffHunk = {
  // The "@@ -10,4 +10,5 @@" part, as Git wrote it.
  rangeText: string;
  // What follows the second "@@": usually the enclosing function, as Git found it.
  sectionHeading: string;
  oldStart: number;
  newStart: number;
  rows: DiffRow[];
};

export type SplitDiffRow = { oldRow: DiffRow | null; newRow: DiffRow | null };

const HUNK_HEADER_PATTERN = /^(@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@) ?(.*)$/;

// Git's header lines ("diff --git", "index", "---", "+++") come before the first hunk and are left out.
export function parseUnifiedDiff(diffText: string): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  let currentHunk: DiffHunk | undefined;
  let oldLineNumber = 0;
  let newLineNumber = 0;
  const diffLines = diffText.endsWith("\n") ? diffText.slice(0, -1).split("\n") : diffText.split("\n");

  diffLines.forEach((diffLine) => {
    if (diffLine.startsWith("diff --git ")) {
      currentHunk = undefined;
      return;
    }
    const hunkHeaderMatch = HUNK_HEADER_PATTERN.exec(diffLine);
    if (hunkHeaderMatch) {
      oldLineNumber = Number(hunkHeaderMatch[2]);
      newLineNumber = Number(hunkHeaderMatch[3]);
      currentHunk = {
        rangeText: hunkHeaderMatch[1] ?? "",
        sectionHeading: hunkHeaderMatch[4] ?? "",
        oldStart: oldLineNumber,
        newStart: newLineNumber,
        rows: [],
      };
      hunks.push(currentHunk);
      return;
    }
    if (!currentHunk) return;
    const text = diffLine.slice(1);
    if (diffLine.startsWith("+")) {
      currentHunk.rows.push({ kind: "addition", oldLineNumber: null, newLineNumber, text });
      newLineNumber += 1;
    } else if (diffLine.startsWith("-")) {
      currentHunk.rows.push({ kind: "deletion", oldLineNumber, newLineNumber: null, text });
      oldLineNumber += 1;
    } else if (diffLine.startsWith("\\")) {
      currentHunk.rows.push({ kind: "note", oldLineNumber: null, newLineNumber: null, text: diffLine.slice(2) });
    } else {
      currentHunk.rows.push({ kind: "context", oldLineNumber, newLineNumber, text });
      oldLineNumber += 1;
      newLineNumber += 1;
    }
  });
  return hunks;
}

// Side by side: each run of deletions is set against the additions that follow it, line for line.
export function pairSplitRows(rows: readonly DiffRow[]): SplitDiffRow[] {
  const splitRows: SplitDiffRow[] = [];
  let rowIndex = 0;
  while (rowIndex < rows.length) {
    const row = rows[rowIndex]!;
    if (row.kind !== "deletion" && row.kind !== "addition") {
      splitRows.push({ oldRow: row, newRow: row });
      rowIndex += 1;
      continue;
    }
    const deletedRows: DiffRow[] = [];
    const addedRows: DiffRow[] = [];
    while (rows[rowIndex]?.kind === "deletion") deletedRows.push(rows[rowIndex++]!);
    while (rows[rowIndex]?.kind === "addition") addedRows.push(rows[rowIndex++]!);
    for (let pairIndex = 0; pairIndex < Math.max(deletedRows.length, addedRows.length); pairIndex += 1) {
      splitRows.push({ oldRow: deletedRows[pairIndex] ?? null, newRow: addedRows[pairIndex] ?? null });
    }
  }
  return splitRows;
}
