import { findHighlightLanguageForPath, highlightCodeLine } from "../diff/highlightCodeLine";
import { AlertIcon } from "./icons";

type CodeSnippetProps = {
  code: string;
  path: string;
  // False when the server couldn't find this code in the file: it is shown, with a warning, as Claude wrote it.
  isVerified: boolean;
};

// A few lines from a file, highlighted like the diff, under the path they come from.
export function CodeSnippet({ code, path, isVerified }: CodeSnippetProps) {
  const languageName = findHighlightLanguageForPath(path);
  const codeLines = code.replace(/\s+$/, "").split("\n");
  return (
    <div className="overflow-hidden rounded-md border border-border-default">
      <div className="flex items-center gap-2 border-b border-border-default bg-canvas-subtle px-3 py-1.5 font-mono text-xs text-fg-muted">
        <span className="min-w-0 truncate" title={path}>
          {path}
        </span>
        {!isVerified && (
          <span
            className="ml-auto flex shrink-0 items-center gap-1 font-sans text-attention-fg"
            title="Reviewdesk didn't find this code in the file: Claude may have paraphrased it"
          >
            <AlertIcon size={12} /> Not found in the file
          </span>
        )}
      </div>
      <pre className="overflow-x-auto bg-canvas px-3 py-2 font-mono text-xs leading-5">
        {codeLines.map((codeLine, lineIndex) => (
          // The lines never reorder, so their position is a stable key.
          <div key={lineIndex} dangerouslySetInnerHTML={{ __html: highlightCodeLine(codeLine, languageName) || " " }} />
        ))}
      </pre>
    </div>
  );
}
