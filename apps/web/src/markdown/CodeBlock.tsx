import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";
import { HIGHLIGHT_LANGUAGE_BY_FILE_EXTENSION } from "./constants";

type CodeBlockProps = {
  code: string;
  languageName?: string;
  filePath?: string;
};

function findHighlightLanguage({ languageName, filePath }: Omit<CodeBlockProps, "code">) {
  const fileExtension = filePath?.split(".").pop()?.toLowerCase();
  const candidateName = languageName ?? (fileExtension && HIGHLIGHT_LANGUAGE_BY_FILE_EXTENSION[fileExtension]);
  return candidateName && hljs.getLanguage(candidateName) ? candidateName : undefined;
}

export function CodeBlock({ code, languageName, filePath }: CodeBlockProps) {
  const highlightLanguage = findHighlightLanguage({ languageName, filePath });
  const codeClassName = "hljs block overflow-x-auto rounded border border-gray-800 !bg-gray-950 p-3 font-mono text-xs leading-5";

  if (!highlightLanguage) {
    return (
      <pre>
        <code className={codeClassName}>{code}</code>
      </pre>
    );
  }
  // highlight.js escapes the code it returns, so this HTML holds only its own <span> tags.
  const highlightedHtml = hljs.highlight(code, { language: highlightLanguage, ignoreIllegals: true }).value;
  return (
    <pre>
      <code className={codeClassName} dangerouslySetInnerHTML={{ __html: highlightedHtml }} />
    </pre>
  );
}
