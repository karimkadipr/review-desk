import { useState } from "react";
import type { LearnItem } from "@reviewdesk/shared";
import { CodeBlock } from "../../markdown/CodeBlock";
import { MarkdownText } from "../../markdown/MarkdownText";

type LearnItemCardProps = {
  learnItem: LearnItem;
  isExampleFileChanged: boolean;
  onFileOpen: (filePath: string) => void;
  onMarkAsKnown: (learnItem: LearnItem) => void;
};

export function LearnItemCard({ learnItem, isExampleFileChanged, onFileOpen, onMarkAsKnown }: LearnItemCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <li className="rounded border border-gray-800 bg-gray-900">
      <div className="flex items-start gap-2 px-4 py-3">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="min-w-0 flex-1 text-left"
        >
          <span className="flex items-baseline gap-2">
            <span className="w-3 shrink-0 text-xs text-gray-500">{isExpanded ? "▾" : "▸"}</span>
            <span className="font-medium text-gray-100">{learnItem.title}</span>
            {learnItem.isNewDependency && (
              <span className="shrink-0 rounded bg-blue-900/60 px-1.5 text-xs font-medium text-blue-200">New dependency</span>
            )}
          </span>
          <span className="mt-0.5 block pl-5 text-sm text-gray-400">{learnItem.whyItMatters}</span>
        </button>
        <button
          type="button"
          onClick={() => onMarkAsKnown(learnItem)}
          title="Hide this topic now and in future runs"
          className="shrink-0 rounded border border-gray-700 px-2 py-0.5 text-xs text-gray-400 hover:bg-gray-800"
        >
          Mark as known
        </button>
      </div>
      {isExpanded && (
        <LearnItemDetails learnItem={learnItem} isExampleFileChanged={isExampleFileChanged} onFileOpen={onFileOpen} />
      )}
    </li>
  );
}

function LearnItemDetails({ learnItem, isExampleFileChanged, onFileOpen }: Omit<LearnItemCardProps, "onMarkAsKnown">) {
  const [isQueryCopied, setIsQueryCopied] = useState(false);
  const { path: examplePath, snippet } = learnItem.exampleFromDiff;

  function copyLearnMoreQuery() {
    void navigator.clipboard.writeText(learnItem.learnMoreQuery).then(() => setIsQueryCopied(true));
  }

  return (
    <div className="space-y-3 border-t border-gray-800 px-4 py-3 pl-9 text-sm text-gray-200">
      <MarkdownText markdownText={learnItem.explanationMd} />

      <div className="space-y-1">
        <p className="text-xs text-gray-400">
          In this change:{" "}
          {isExampleFileChanged ? (
            <button type="button" onClick={() => onFileOpen(examplePath)} className="font-mono text-blue-400 hover:underline">
              {examplePath}
            </button>
          ) : (
            <span className="font-mono">{examplePath}</span>
          )}
        </p>
        <CodeBlock code={snippet} filePath={examplePath} />
        {!learnItem.isSnippetInDiff && (
          <p className="text-xs text-amber-400">
            This snippet wasn't found in the diff of {examplePath}, so Claude may have paraphrased or invented it.
            Check the diff before relying on it.
          </p>
        )}
      </div>

      {learnItem.pitfalls.length > 0 && (
        <div>
          <p className="font-medium text-gray-100">Pitfalls</p>
          <ul className="list-disc pl-5">
            {learnItem.pitfalls.map((pitfall) => (
              <li key={pitfall}>{pitfall}</li>
            ))}
          </ul>
        </div>
      )}

      {learnItem.learnMoreQuery && (
        <p className="flex items-center gap-2 text-xs text-gray-400">
          <span>
            Search for: <span className="text-gray-200">{learnItem.learnMoreQuery}</span>
          </span>
          <button type="button" onClick={copyLearnMoreQuery} className="text-blue-400 hover:underline">
            {isQueryCopied ? "Copied" : "Copy"}
          </button>
        </p>
      )}
    </div>
  );
}
