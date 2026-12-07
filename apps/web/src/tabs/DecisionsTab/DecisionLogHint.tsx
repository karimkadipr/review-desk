import { useState } from "react";
import { DECISION_LOG_INSTRUCTION } from "../../decisions/constants";

// Without a log, the map rests on transcripts and guesses from the diff; this shows how to get the better source.
export function DecisionLogHint({
  decisionLogPath,
}: {
  decisionLogPath: string;
}) {
  const [isCopied, setIsCopied] = useState(false);
  return (
    <div className="max-w-2xl rounded border border-gray-800 bg-gray-900 p-3 text-sm text-gray-300">
      <p>
        No <span className="font-mono">{decisionLogPath}</span> in this
        repository, so decisions come from Claude Code session transcripts and,
        as a last resort, from the diff (shown dashed). For a map you can trust,
        add this to the repository's{" "}
        <span className="font-mono">CLAUDE.md</span>:
      </p>
      <pre className="mt-2 rounded bg-gray-950 p-2 text-xs whitespace-pre-wrap text-gray-200">
        {DECISION_LOG_INSTRUCTION}
      </pre>
      <button
        type="button"
        onClick={() =>
          void navigator.clipboard
            .writeText(DECISION_LOG_INSTRUCTION)
            .then(() => setIsCopied(true))
        }
        className="mt-2 text-xs text-blue-400 hover:underline"
      >
        {isCopied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
