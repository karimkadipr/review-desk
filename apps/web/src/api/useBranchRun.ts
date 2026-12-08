import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { postAndReadServerSentEvents } from "./postAndReadServerSentEvents";

// What a run in progress has done so far, for the progress panel.
export type RunProgress = {
  startedAt: number;
  // One line per file Claude read, search or listing, oldest first.
  activityMessages: string[];
};

export type BranchRunStatus = "loading" | "idle" | "running" | "completed" | "failed";

export type BranchRunState<Run> = {
  status: BranchRunStatus;
  // The run on screen: the stored one on load, replaced only when a new run completes.
  run: Run | undefined;
  // What the server said when the current run started, for the status line.
  progressMessage: string | undefined;
  // Set while a run is going.
  runProgress: RunProgress | undefined;
  errorMessage: string | undefined;
};

type RunEvent<Run> =
  | { type: "started" }
  | { type: "activity"; message: string }
  | { type: "completed"; run: Run }
  | { type: "failed"; message: string };

// What the stored run depends on: the branch it explains, and the files as they are now (read again on window focus
// and Refresh), so the "out of date" mark follows the work.
export type BranchRunWatch = {
  branchName: string | undefined;
  changesFingerprint: string | undefined;
};

type UseBranchRunOptions<Run, EventSchema extends z.ZodType> = BranchRunWatch & {
  url: string;
  // GET answers with the stored run for the current branch, or null before its first one.
  readStoredRun: () => Promise<Run | null>;
  eventSchema: EventSchema;
  // Turns a streamed event into the hook's own shape, with a progress line for "started".
  readEvent: (runEvent: z.infer<EventSchema>) => RunEvent<Run> & { progressMessage?: string };
};

const LOADING_STATE = {
  status: "loading",
  run: undefined,
  progressMessage: undefined,
  runProgress: undefined,
  errorMessage: undefined,
} as const;

// Enough to show the recent activity and count it; a long run reads far fewer files than this.
const MAXIMUM_KEPT_ACTIVITY_MESSAGES = 1000;

// For the tabs that explain the whole branch: they show the branch's last stored result straight away, and start a
// new Claude run only on request. Another branch's result is never kept on screen: a branch switch empties the tab
// and loads what the new branch has, if anything.
export function useBranchRun<Run, EventSchema extends z.ZodType>({
  url,
  readStoredRun,
  eventSchema,
  readEvent,
  branchName,
  changesFingerprint,
}: UseBranchRunOptions<Run, EventSchema>) {
  const [runState, setRunState] = useState<BranchRunState<Run>>(LOADING_STATE);
  const branchNameRef = useRef(branchName);
  const shownBranchNameRef = useRef(branchName);

  useEffect(() => {
    branchNameRef.current = branchName;
    // The first name to arrive is the branch the page loaded on: nothing to clear.
    const isBranchSwitch = shownBranchNameRef.current !== undefined && shownBranchNameRef.current !== branchName;
    shownBranchNameRef.current = branchName ?? shownBranchNameRef.current;
    // A run still going for the old branch carries on in the background; its result is saved for that branch.
    if (isBranchSwitch) setRunState(LOADING_STATE);

    let isCurrent = true;
    readStoredRun().then(
      (storedRun) => {
        if (!isCurrent) return;
        setRunState((previousState) => {
          // A run in progress is left alone, and a failure's message stays until the branch changes.
          if (previousState.status === "running") return previousState;
          if (previousState.status === "failed" && !isBranchSwitch) return { ...previousState, run: storedRun ?? previousState.run };
          return storedRun
            ? { status: "completed", run: storedRun, progressMessage: undefined, runProgress: undefined, errorMessage: undefined }
            : { status: "idle", run: undefined, progressMessage: undefined, runProgress: undefined, errorMessage: undefined };
        });
      },
      (loadError: unknown) => {
        if (!isCurrent) return;
        setRunState((previousState) =>
          previousState.status === "loading"
            ? { ...previousState, status: "failed", errorMessage: loadError instanceof Error ? loadError.message : String(loadError) }
            : previousState,
        );
      },
    );
    return () => {
      isCurrent = false;
    };
    // The reader never changes: the repository can't change without a reload.
  }, [branchName, changesFingerprint]);

  async function startRun() {
    const runBranchName = branchNameRef.current;
    const isForShownBranch = () => branchNameRef.current === runBranchName;
    setRunState((previousState) => ({
      ...previousState,
      status: "running",
      progressMessage: undefined,
      runProgress: { startedAt: Date.now(), activityMessages: [] },
      errorMessage: undefined,
    }));
    try {
      await postAndReadServerSentEvents(url, (eventData) => {
        const runEvent = readEvent(eventSchema.parse(JSON.parse(eventData)));
        // The branch was switched during the run: its result is saved for that branch and shown when it is back.
        if (!isForShownBranch()) return;
        setRunState((previousState) => {
          if (runEvent.type === "started") return { ...previousState, progressMessage: runEvent.progressMessage };
          if (runEvent.type === "activity") {
            if (!previousState.runProgress) return previousState;
            const activityMessages = [...previousState.runProgress.activityMessages, runEvent.message];
            return {
              ...previousState,
              runProgress: { ...previousState.runProgress, activityMessages: activityMessages.slice(-MAXIMUM_KEPT_ACTIVITY_MESSAGES) },
            };
          }
          if (runEvent.type === "completed") {
            return { status: "completed", run: runEvent.run, progressMessage: undefined, runProgress: undefined, errorMessage: undefined };
          }
          return { ...previousState, status: "failed", errorMessage: runEvent.message };
        });
      });
      if (!isForShownBranch()) return;
      setRunState((previousState) =>
        previousState.status === "running"
          ? { ...previousState, status: "failed", errorMessage: "The server closed the connection before the run finished." }
          : previousState,
      );
    } catch (runError) {
      if (!isForShownBranch()) return;
      const errorMessage = runError instanceof Error ? runError.message : String(runError);
      setRunState((previousState) => ({ ...previousState, status: "failed", errorMessage }));
    }
  }

  return { runState, startRun };
}

