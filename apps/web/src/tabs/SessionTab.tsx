import { useState } from "react";
import type { SessionReportResponse, SessionTurn } from "@reviewdesk/shared";
import { formatTimeAgo } from "../agentContext/formatTimeAgo";
import { FileLocation } from "../reviewSignals/FileLocation";
import { Section } from "../ui/Section";

type SessionTabProps = {
  sessionReport: SessionReportResponse | undefined;
  isLoading: boolean;
  errorMessage: string | undefined;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
};

const SHOWN_TURN_COUNT = 30;

// How the agent's work on this branch went, read from Claude Code's session files at no cost: where it struggled
// (bugs collect where the agent fought the code), the commands that kept failing, your corrections, then everything
// you asked, in order.
export function SessionTab({ sessionReport, isLoading, errorMessage, openableFilePaths, onFileOpen }: SessionTabProps) {
  const [isShowingAllTurns, setIsShowingAllTurns] = useState(false);
  if (errorMessage) return <p className="p-6 text-danger-fg">Couldn't read the session history: {errorMessage}</p>;
  if (!sessionReport) return <p className="p-6 text-fg-muted">{isLoading ? "Reading Claude Code's session history…" : ""}</p>;
  if (sessionReport.sessionCount === 0) {
    return (
      <div className="max-w-2xl space-y-3 p-6 text-gray-300">
        <p>No Claude Code session for this repository since the branch started.</p>
        <p className="text-fg-muted">
          Session reads the history Claude Code keeps on this computer: what you asked, what the agent edited, which edits
          it took back and which commands failed. It never calls Claude.
        </p>
      </div>
    );
  }

  const { totals, roughSpots, failedCommands, turns } = sessionReport;
  const corrections = turns.filter((turn) => turn.isCorrection);
  const shownTurns = isShowingAllTurns ? turns : turns.slice(-SHOWN_TURN_COUNT);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-6 py-6">
      <header className="space-y-1">
        <h1 className="text-lg font-medium text-gray-50">
          {roughSpots.length === 0 && corrections.length === 0 ? "The work went smoothly" : "Where the agent struggled"}
        </h1>
        <p className="text-sm text-fg-muted tabular-nums">
          <span>
            {sessionReport.sessionCount} {sessionReport.sessionCount === 1 ? "session" : "sessions"} · {totals.requests} requests ·{" "}
            {totals.edits} edits
          </span>
          <Count value={totals.corrections} label={["correction", "corrections"]} isWarning />
          <Count value={totals.undoneEdits} label={["edit undone", "edits undone"]} isWarning />
          <Count value={totals.failedCommands} label={["failed command", "failed commands"]} />
          <Count value={totals.interruptions} label={["interruption", "interruptions"]} />
          <Count value={totals.rejectedToolCalls} label={["tool call you refused", "tool calls you refused"]} />
        </p>
      </header>

      <Section title="Files it fought with" count={roughSpots.length}>
        <p className="-mt-1 text-sm text-fg-muted">Edited many times, edits taken back, or edited after you corrected it. Read these closely.</p>
        {roughSpots.length === 0 ? (
          <p className="text-sm text-gray-600">No file stands out.</p>
        ) : (
          <ul className="divide-y divide-border-muted rounded-md border border-border-default">
            {roughSpots.map((roughSpot) => (
              <li key={roughSpot.path} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
                <FileLocation filePath={roughSpot.path} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
                <span className="ml-auto flex gap-3 text-xs text-fg-muted tabular-nums">
                  <span>{roughSpot.editCount} edits</span>
                  {roughSpot.undoCount > 0 && <span className="text-[#ff7b72]">{roughSpot.undoCount} undone</span>}
                  {roughSpot.editsAfterCorrectionCount > 0 && (
                    <span className="text-[#e3b341]">{roughSpot.editsAfterCorrectionCount} after a correction</span>
                  )}
                  {roughSpot.failedEditCount > 0 && <span>{roughSpot.failedEditCount} failed</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {corrections.length > 0 && (
        <Section title="Your corrections" count={corrections.length}>
          <p className="-mt-1 text-sm text-fg-muted">Messages that read as “that's not right”, and the files the agent changed in reply.</p>
          <TurnList turns={corrections} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
        </Section>
      )}

      {failedCommands.length > 0 && (
        <Section title="Commands that failed" count={failedCommands.length}>
          <ul className="divide-y divide-border-muted rounded-md border border-border-default">
            {failedCommands.map((failedCommand) => (
              <li key={failedCommand.command} className="space-y-1 px-3 py-2">
                <p className="flex items-baseline gap-3">
                  <code className="min-w-0 flex-1 truncate font-mono text-xs text-gray-100" title={failedCommand.command}>
                    {failedCommand.command}
                  </code>
                  <span className="shrink-0 text-xs text-fg-muted tabular-nums">
                    {failedCommand.failureCount > 1 && <span className="text-[#e3b341]">{failedCommand.failureCount}× · </span>}
                    {formatTimeAgo(failedCommand.lastFailedAt)}
                  </span>
                </p>
                {failedCommand.errorExcerpt && <p className="line-clamp-2 font-mono text-xs text-fg-muted">{failedCommand.errorExcerpt}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        title="What you asked"
        count={turns.length}
        aside={
          turns.length > SHOWN_TURN_COUNT && (
            <button type="button" onClick={() => setIsShowingAllTurns(!isShowingAllTurns)} className="text-xs text-accent-fg hover:underline">
              {isShowingAllTurns ? `Show the last ${SHOWN_TURN_COUNT}` : `Show all ${turns.length}`}
            </button>
          )
        }
      >
        <TurnList turns={shownTurns} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
      </Section>
    </div>
  );
}

function Count({ value, label, isWarning = false }: { value: number; label: readonly [string, string]; isWarning?: boolean }) {
  if (value === 0) return null;
  return (
    <>
      {" · "}
      <span className={isWarning ? "text-[#e3b341]" : undefined}>
        {value} {value === 1 ? label[0] : label[1]}
      </span>
    </>
  );
}

function TurnList({
  turns,
  openableFilePaths,
  onFileOpen,
}: {
  turns: readonly SessionTurn[];
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
}) {
  return (
    <ol className="divide-y divide-border-muted rounded-md border border-border-default">
      {turns.map((turn) => (
        <li key={`${turn.timestamp}:${turn.request}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 px-3 py-2">
          <span className="pt-0.5 text-xs text-fg-muted" title={new Date(turn.timestamp).toLocaleString()}>
            {formatTimeAgo(turn.timestamp)}
          </span>
          <span className="min-w-0 space-y-1">
            <span className="line-clamp-3 text-sm text-gray-200">{turn.request}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted tabular-nums">
              {turn.isCorrection && <span className="text-[#e3b341]">Correction</span>}
              {turn.wasInterrupted && <span>Interrupted</span>}
              {turn.editCount > 0 && <span>{turn.editCount} edits</span>}
              {turn.failedCommandCount > 0 && <span>{turn.failedCommandCount} failed commands</span>}
              {turn.editedPaths.slice(0, 4).map((editedPath) => (
                <FileLocation key={editedPath} filePath={editedPath} openableFilePaths={openableFilePaths} onFileOpen={onFileOpen} />
              ))}
              {turn.editedPaths.length > 4 && <span>+{turn.editedPaths.length - 4} files</span>}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
