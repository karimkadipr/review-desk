import { useEffect, useMemo, useRef } from "react";
import { useRepositoryFileQuery } from "../api/useRepositoryFileQuery";
import { findHighlightLanguageForPath, highlightCodeLine } from "../diff/highlightCodeLine";
import { CopyPathButton } from "../tabs/DiffTab";
import { FileIcon, XIcon } from "../ui/icons";

// Where to open a file: a line, or a piece of code to find in it. Either marks the lines it covers.
export type FileViewTarget = { filePath: string; line?: number; snippet?: string };

type FileViewerDrawerProps = {
  fileViewTarget: FileViewTarget;
  // Set when the branch changed the file, so its diff can be opened instead.
  onOpenDiff: (() => void) | undefined;
  onClose: () => void;
};

// The lines a target points at, 1-based and inclusive: the snippet's lines where they appear in the file in order,
// else the line given. Undefined when neither is found.
export function findTargetLines(fileLines: readonly string[], { line, snippet }: Omit<FileViewTarget, "filePath">) {
  const snippetLines = (snippet ?? "").split("\n").map((snippetLine) => snippetLine.trim()).filter((snippetLine) => snippetLine !== "");
  if (snippetLines.length > 0) {
    const trimmedFileLines = fileLines.map((fileLine) => fileLine.trim());
    for (let startIndex = 0; startIndex < trimmedFileLines.length; startIndex += 1) {
      if (!trimmedFileLines[startIndex]?.includes(snippetLines[0] ?? "")) continue;
      let fileIndex = startIndex;
      const isWholeSnippetFound = snippetLines.every((snippetLine) => {
        while (fileIndex < trimmedFileLines.length && trimmedFileLines[fileIndex] === "") fileIndex += 1;
        const isFound = trimmedFileLines[fileIndex]?.includes(snippetLine) ?? false;
        fileIndex += 1;
        return isFound;
      });
      if (isWholeSnippetFound) return { firstLine: startIndex + 1, lastLine: fileIndex };
    }
  }
  if (line !== undefined && line >= 1 && line <= fileLines.length) return { firstLine: line, lastLine: line };
  return undefined;
}

// A whole file as it is now, beside the view that mentioned it: for following a step into code the branch didn't touch,
// or reading a changed file in full rather than as a diff.
export function FileViewerDrawer({ fileViewTarget, onOpenDiff, onClose }: FileViewerDrawerProps) {
  const { filePath } = fileViewTarget;
  const repositoryFileQuery = useRepositoryFileQuery(filePath);

  useEffect(() => {
    function closeOnEscape(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close the file" onClick={onClose} className="absolute inset-0 cursor-default bg-black/40" />
      <aside
        role="dialog"
        aria-label={`File ${filePath}`}
        className="relative flex h-full w-[min(960px,70vw)] flex-col border-l border-border-default bg-canvas shadow-2xl"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-border-default bg-canvas-subtle px-3 py-2">
          <FileIcon size={14} className="shrink-0 text-fg-muted" />
          <p className="min-w-0 truncate font-mono text-xs text-gray-100" title={filePath}>
            {filePath}
          </p>
          <CopyPathButton filePath={filePath} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {onOpenDiff && (
              <button
                type="button"
                onClick={onOpenDiff}
                title="Show what this branch changed in the file"
                className="flex items-center gap-1 rounded-md border border-border-default px-2 py-1 text-xs text-gray-100 hover:bg-gray-800"
              >
                Open the diff
              </button>
            )}
            <button
              type="button"
              aria-label="Close"
              title="Close (Esc)"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-gray-800 hover:text-gray-100"
            >
              <XIcon />
            </button>
          </div>
        </header>
        <div className="min-h-0 flex-1 overflow-auto">
          {repositoryFileQuery.isPending && <p className="px-4 py-6 text-center text-fg-muted">Loading the file…</p>}
          {repositoryFileQuery.isError && <p className="px-4 py-6 text-center text-danger-fg">{repositoryFileQuery.error.message}</p>}
          {repositoryFileQuery.data && <FileLines fileViewTarget={fileViewTarget} fileText={repositoryFileQuery.data.text} />}
        </div>
      </aside>
    </div>
  );
}

function FileLines({ fileViewTarget, fileText }: { fileViewTarget: FileViewTarget; fileText: string }) {
  const { filePath, line, snippet } = fileViewTarget;
  const fileLines = useMemo(() => fileText.replace(/\n$/, "").split("\n"), [fileText]);
  const languageName = findHighlightLanguageForPath(filePath);
  const highlightedLines = useMemo(() => fileLines.map((fileLine) => highlightCodeLine(fileLine, languageName)), [fileLines, languageName]);
  const targetLines = useMemo(() => findTargetLines(fileLines, { line, snippet }), [fileLines, line, snippet]);
  const firstTargetRowRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    firstTargetRowRef.current?.scrollIntoView({ block: "center" });
  }, [targetLines?.firstLine]);

  const isTargetLine = (lineNumber: number) =>
    targetLines !== undefined && lineNumber >= targetLines.firstLine && lineNumber <= targetLines.lastLine;

  return (
    <>
      {(line !== undefined || snippet) && !targetLines && (
        <p className="border-b border-border-muted px-3 py-1.5 text-xs text-attention-fg">
          The step's code wasn't found in the file as it is now: it may have changed since the flow was made.
        </p>
      )}
      <table className="w-full border-collapse font-mono text-xs leading-5">
        <tbody>
          {highlightedLines.map((highlightedLine, lineIndex) => {
            const lineNumber = lineIndex + 1;
            const isTarget = isTargetLine(lineNumber);
            return (
              <tr
                key={lineNumber}
                ref={isTarget && lineNumber === targetLines?.firstLine ? firstTargetRowRef : undefined}
                className={isTarget ? "bg-attention-fg/15" : undefined}
              >
                <td
                  className={`w-1 select-none border-r border-border-muted px-3 text-right tabular-nums ${
                    isTarget ? "text-attention-fg" : "text-gray-500"
                  }`}
                >
                  {lineNumber}
                </td>
                <td className="whitespace-pre px-3" dangerouslySetInnerHTML={{ __html: highlightedLine || " " }} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
