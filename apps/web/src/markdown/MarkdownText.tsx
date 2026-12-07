import ReactMarkdown, { type Components } from "react-markdown";
import { CodeBlock } from "./CodeBlock";

// Links show as plain text (Claude is told never to write URLs, and none should look trustworthy),
// and images show only their alt text, so rendering never loads anything from the network.
const MARKDOWN_COMPONENTS: Components = {
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => <span className="text-gray-400">[{alt ?? "image"}]</span>,
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const code = String(children ?? "");
    const languageName = /language-([\w-]+)/.exec(className ?? "")?.[1];
    if (languageName === undefined && !code.includes("\n")) {
      return <code className="rounded bg-gray-800 px-1 font-mono text-[0.85em]">{code}</code>;
    }
    return <CodeBlock code={code.replace(/\n$/, "")} languageName={languageName} />;
  },
};

export function MarkdownText({ markdownText }: { markdownText: string }) {
  return (
    <div className="space-y-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-gray-400">
      <ReactMarkdown components={MARKDOWN_COMPONENTS}>{markdownText}</ReactMarkdown>
    </div>
  );
}
