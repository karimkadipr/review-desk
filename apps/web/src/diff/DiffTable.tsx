import { Fragment, useMemo } from "react";
import { highlightCodeLine } from "./highlightCodeLine";
import { pairSplitRows, type DiffHunk, type DiffRow } from "./parseUnifiedDiff";

export type DiffViewMode = "unified" | "split";

type DiffTableProps = {
  hunks: DiffHunk[];
  languageName: string | undefined;
  diffViewMode: DiffViewMode;
};

const LINE_NUMBER_CLASS_NAME =
  "select-none px-2 text-right align-top text-fg-muted/70 whitespace-nowrap";

const ROW_STYLES: Record<DiffRow["kind"], { code: string; number: string; marker: string }> = {
  addition: { code: "bg-addition-line", number: "bg-addition-number text-gray-300", marker: "+" },
  deletion: { code: "bg-deletion-line", number: "bg-deletion-number text-gray-300", marker: "-" },
  context: { code: "", number: "", marker: " " },
  note: { code: "text-fg-muted italic", number: "", marker: " " },
};

function CodeCell({ row, languageName }: { row: DiffRow | null; languageName: string | undefined }) {
  if (!row) return <td className="bg-canvas-subtle" />;
  const rowStyle = ROW_STYLES[row.kind];
  return (
    <td className={`relative py-0 pr-4 pl-6 align-top break-all whitespace-pre-wrap ${rowStyle.code}`}>
      <span className="absolute left-2 select-none text-fg-muted">{rowStyle.marker}</span>
      {row.kind === "note" ? (
        row.text
      ) : (
        <span dangerouslySetInnerHTML={{ __html: highlightCodeLine(row.text, languageName) || " " }} />
      )}
    </td>
  );
}

function NumberCell({ row, side }: { row: DiffRow | null; side: "old" | "new" }) {
  if (!row) return <td className={`${LINE_NUMBER_CLASS_NAME} bg-canvas-subtle`} />;
  const lineNumber = side === "old" ? row.oldLineNumber : row.newLineNumber;
  return <td className={`${LINE_NUMBER_CLASS_NAME} ${ROW_STYLES[row.kind].number}`}>{lineNumber ?? ""}</td>;
}

function HunkHeaderRow({ hunk, columnCount }: { hunk: DiffHunk; columnCount: number }) {
  return (
    <tr>
      <td
        colSpan={columnCount}
        className={`bg-hunk-line py-1 pr-4 text-fg-muted ${columnCount === 3 ? "pl-[124px]" : "pl-[74px]"}`}
      >
        {hunk.rangeText} {hunk.sectionHeading}
      </td>
    </tr>
  );
}

export function DiffTable({ hunks, languageName, diffViewMode }: DiffTableProps) {
  // Highlighting is the slow part; the table re-renders on every sidebar hover otherwise.
  const tableBody = useMemo(() => {
    if (diffViewMode === "split") {
      return hunks.map((hunk, hunkIndex) => (
        <Fragment key={hunkIndex}>
          <HunkHeaderRow hunk={hunk} columnCount={4} />
          {pairSplitRows(hunk.rows).map(({ oldRow, newRow }, rowIndex) => (
            <tr key={rowIndex}>
              <NumberCell row={oldRow} side="old" />
              <CodeCell row={oldRow} languageName={languageName} />
              <NumberCell row={newRow} side="new" />
              <CodeCell row={newRow} languageName={languageName} />
            </tr>
          ))}
        </Fragment>
      ));
    }
    return hunks.map((hunk, hunkIndex) => (
      <Fragment key={hunkIndex}>
        <HunkHeaderRow hunk={hunk} columnCount={3} />
        {hunk.rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            <NumberCell row={row} side="old" />
            <NumberCell row={row} side="new" />
            <CodeCell row={row} languageName={languageName} />
          </tr>
        ))}
      </Fragment>
    ));
  }, [hunks, languageName, diffViewMode]);

  return (
    <table className="w-full table-fixed border-collapse font-mono text-xs leading-5 text-gray-100">
      {diffViewMode === "split" ? (
        <colgroup>
          <col className="w-[50px]" />
          <col />
          <col className="w-[50px]" />
          <col />
        </colgroup>
      ) : (
        <colgroup>
          <col className="w-[50px]" />
          <col className="w-[50px]" />
          <col />
        </colgroup>
      )}
      <tbody>{tableBody}</tbody>
    </table>
  );
}
