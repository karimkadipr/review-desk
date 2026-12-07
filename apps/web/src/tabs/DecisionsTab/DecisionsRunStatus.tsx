import type { DecisionSourceSummary } from "@reviewdesk/shared";
import type { DecisionsRunState } from "../../decisions/types";

function describeSources(sourceSummary: DecisionSourceSummary) {
  const sourceParts = [
    sourceSummary.logEntryCount > 0
      ? `${sourceSummary.logEntryCount} logged ${sourceSummary.logEntryCount === 1 ? "decision" : "decisions"}`
      : "no decision log",
    sourceSummary.transcriptMessageCount > 0
      ? `${sourceSummary.transcriptMessageCount} messages from ${sourceSummary.transcriptSessionCount} Claude Code ${
          sourceSummary.transcriptSessionCount === 1 ? "session" : "sessions"
        }`
      : "no session transcript",
    `${sourceSummary.sentFileCount} ${sourceSummary.sentFileCount === 1 ? "diff" : "diffs"}`,
  ];
  return sourceParts.join(" · ");
}

export function DecisionsRunStatus({
  decisionsRunState,
}: {
  decisionsRunState: DecisionsRunState;
}) {
  const { status, sourceSummary, completedDecisionsRun, errorMessage } =
    decisionsRunState;

  if (status === "running") {
    return (
      <span className="text-sm text-gray-400">
        {sourceSummary
          ? `Asking Claude about ${describeSources(sourceSummary)}… this is one call and can take a few minutes.`
          : "Reading sources…"}
      </span>
    );
  }
  if (status === "failed")
    return <span className="text-sm text-red-400">{errorMessage}</span>;
  if (status === "completed" && completedDecisionsRun) {
    const durationSeconds = (
      completedDecisionsRun.durationMilliseconds / 1000
    ).toFixed(1);
    const costNote = completedDecisionsRun.isFromCache
      ? "from cache"
      : `$${completedDecisionsRun.costUsd.toFixed(3)}`;
    const { invalidLogLineCount } = completedDecisionsRun.sourceSummary;
    return (
      <span className="text-sm text-gray-400">
        Done in {durationSeconds} s · {costNote} · read{" "}
        {describeSources(completedDecisionsRun.sourceSummary)}
        {invalidLogLineCount > 0 && (
          <span className="text-amber-400">
            {" "}
            · {invalidLogLineCount}{" "}
            {invalidLogLineCount === 1 ? "line" : "lines"} of the decision log
            couldn't be read
          </span>
        )}
        {completedDecisionsRun.droppedDecisionCount > 0 && (
          <span title="Decisions claimed to come from the log with no matching line, inferred ones while a log exists, or past the limit of 25">
            {" "}
            · {completedDecisionsRun.droppedDecisionCount} unsupported or extra{" "}
            {completedDecisionsRun.droppedDecisionCount === 1
              ? "decision"
              : "decisions"}{" "}
            removed
          </span>
        )}
      </span>
    );
  }
  return null;
}
