import { useState } from "react";
import { DECISION_LOG_INSTRUCTION } from "../../bigPicture/constants";

// Without a log, decisions rest on session history and what Claude reads in the code; this shows how to get the
// better source.
export function DecisionLogHint({ decisionLogPath }: { decisionLogPath: string }) {
  const [isCopied, setIsCopied] = useState(false);
  return (
    <div className="max-w-2xl rounded-md border border-border-default bg-canvas-subtle p-3 text-sm text-gray-300">
      <p>
        No <span className="font-mono">{decisionLogPath}</span> in this repository, so decisions come from your Claude
        Code sessions and from reading the code. To have the coding agent record its decisions as it makes them, add
        this to the repository's <span className="font-mono">CLAUDE.md</span>:
      </p>
      <pre className="mt-2 rounded-md bg-canvas p-2 text-xs whitespace-pre-wrap text-gray-200">{DECISION_LOG_INSTRUCTION}</pre>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(DECISION_LOG_INSTRUCTION).then(() => setIsCopied(true))}
        className="mt-2 text-xs text-accent-fg hover:underline"
      >
        {isCopied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
