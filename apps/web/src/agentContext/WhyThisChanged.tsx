import { useState } from "react";
import type { FileAgentContext } from "@reviewdesk/shared";
import { formatTimeAgo } from "./formatTimeAgo";

type WhyThisChangedProps = {
  fileAgentContext: FileAgentContext | undefined;
};

function pluralize(count: number, singular: string) {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

// What the developer asked the coding agent for when it edited this file, read from its session history.
// A section of the review notes box above the diff; left out by the caller when there is no session history.
export function WhyThisChanged({ fileAgentContext }: WhyThisChangedProps) {
  const [isShowingEarlierRequests, setIsShowingEarlierRequests] = useState(false);

  // Quiet on purpose: many files are legitimately changed by commands (formatters, codemods, scripts).
  if (!fileAgentContext) {
    return <p className="px-4 py-2 text-xs text-fg-muted">No recorded Claude Code edit since the last commit.</p>;
  }

  const latestRequest = fileAgentContext.requests.at(-1);
  const earlierRequests = fileAgentContext.requests.slice(0, -1);
  return (
    <section>
      <header className="flex items-center gap-2 border-b border-border-muted bg-canvas-subtle px-4 py-2">
        <span className="font-semibold text-gray-100">Your request</span>
        {latestRequest?.sessionTitle && (
          <span className="min-w-0 truncate text-fg-muted">in {latestRequest.sessionTitle}</span>
        )}
        <span className="ml-auto shrink-0 text-xs text-fg-muted">
          {pluralize(fileAgentContext.editCount, "edit")}, last {formatTimeAgo(fileAgentContext.lastEditedAt)}
        </span>
      </header>
      <div className="space-y-3 px-4 py-3 leading-6">
        {latestRequest ? (
          <div className="border-l-2 border-gray-700 pl-3">
            <p className="whitespace-pre-line text-gray-100">{latestRequest.text}</p>
            <p className="text-xs text-fg-muted">Sent {formatTimeAgo(latestRequest.timestamp)}</p>
          </div>
        ) : (
          <p className="text-fg-muted">Claude Code edited this file, but the message behind it wasn't recorded.</p>
        )}
        {earlierRequests.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setIsShowingEarlierRequests(!isShowingEarlierRequests)}
              className="text-xs text-accent-fg hover:underline"
            >
              {isShowingEarlierRequests ? "Hide" : "Show"} {pluralize(earlierRequests.length, "earlier message")}
            </button>
            {isShowingEarlierRequests && (
              <ul className="mt-2 space-y-2">
                {earlierRequests.map((request) => (
                  <li key={request.timestamp + request.text} className="border-l-2 border-border-muted pl-3 text-gray-300">
                    {request.text}
                    <span className="ml-2 text-xs text-fg-muted">{formatTimeAgo(request.timestamp)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {fileAgentContext.helperAgentTasks.length > 0 && (
          <p className="text-gray-300">
            <span className="text-fg-muted">Edited by a helper agent: </span>
            {fileAgentContext.helperAgentTasks.join(", ")}
          </p>
        )}
        {fileAgentContext.agentNotes.length > 0 && (
          <div>
            <p className="text-fg-muted">Claude Code's notes while editing</p>
            {fileAgentContext.agentNotes.map((agentNote) => (
              <p key={agentNote} className="text-gray-300">
                {agentNote}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
