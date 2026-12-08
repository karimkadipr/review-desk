import { useState } from "react";
import type { StagingState, TriagedFile } from "@reviewdesk/shared";
import { selectPathsByScore, type ScoreRange } from "../../staging/selectPathsByScore";
import { SCORE_RANGE_PRESETS } from "./constants";

type StageByScoreBarProps = {
  triagedFiles: readonly TriagedFile[];
  stagingStateByPath: ReadonlyMap<string, StagingState>;
  isStagingPending: boolean;
  onStagedChange: (paths: readonly string[], isStaged: boolean) => void;
};

// Stages a whole score range at once, so the files triage calls safe can be accepted in one click.
export function StageByScoreBar({ triagedFiles, stagingStateByPath, isStagingPending, onStagedChange }: StageByScoreBarProps) {
  const [highestCustomScore, setHighestCustomScore] = useState(3);

  function describeRange(scoreRange: ScoreRange) {
    const paths = selectPathsByScore(triagedFiles, scoreRange);
    const pathsToStage = paths.filter((path) => stagingStateByPath.get(path) !== "staged");
    return { paths, pathsToStage };
  }

  const customRange = { lowestScore: 1, highestScore: highestCustomScore };
  const { paths: customPaths, pathsToStage: customPathsToStage } = describeRange(customRange);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border-muted px-4 py-2 text-xs">
      <span className="mr-1 text-fg-muted">Stage by score</span>
      {SCORE_RANGE_PRESETS.map((scoreRangePreset) => {
        const { paths, pathsToStage } = describeRange(scoreRangePreset);
        const isAllStaged = paths.length > 0 && pathsToStage.length === 0;
        return (
          <button
            key={scoreRangePreset.label}
            type="button"
            disabled={isStagingPending || paths.length === 0}
            onClick={() => onStagedChange(isAllStaged ? paths : pathsToStage, !isAllStaged)}
            title={
              isAllStaged
                ? `Unstage the ${paths.length} files scored ${scoreRangePreset.label}`
                : `Stage the ${pathsToStage.length} unstaged files scored ${scoreRangePreset.label}`
            }
            className="flex h-7 items-center gap-1.5 rounded-md border border-border-default px-2.5 text-gray-200 hover:bg-canvas-subtle disabled:opacity-40"
          >
            {isAllStaged ? "Unstage" : "Stage"} {scoreRangePreset.label}
            <span className="text-fg-muted tabular-nums">{isAllStaged ? paths.length : pathsToStage.length}</span>
          </button>
        );
      })}
      <span className="mx-1 h-4 w-px bg-border-muted" />
      <label className="flex items-center gap-1.5 text-fg-muted">
        Score 1 to
        <select
          value={highestCustomScore}
          onChange={(changeEvent) => setHighestCustomScore(Number(changeEvent.target.value))}
          className="h-7 rounded-md border border-border-default bg-canvas px-1.5 text-gray-100"
        >
          {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => (
            <option key={score} value={score}>
              {score}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={isStagingPending || customPathsToStage.length === 0}
        onClick={() => onStagedChange(customPathsToStage, true)}
        className="flex h-7 items-center rounded-md border border-border-default px-2.5 text-gray-200 hover:bg-canvas-subtle disabled:opacity-40"
      >
        Stage {customPathsToStage.length} {customPathsToStage.length === 1 ? "file" : "files"}
      </button>
      {customPaths.length > 0 && customPathsToStage.length === 0 && (
        <span className="text-fg-muted">all already staged</span>
      )}
    </div>
  );
}
