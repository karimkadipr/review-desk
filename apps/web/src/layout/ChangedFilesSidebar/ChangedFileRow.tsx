import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { FilePathLabel } from "../../files/FilePathLabel";
import { ScoreBadge } from "../../triage/ScoreBadge";
import { CHANGE_KIND_BADGES } from "./constants";

type ChangedFileRowProps = {
  changedFile: ChangedFile;
  triagedFile: TriagedFile | undefined;
  hasTriageRun: boolean;
  isSelected: boolean;
  isReviewed: boolean;
  onSelect: (filePath: string) => void;
  stagingAction: "stage" | "unstage";
  isStagingDisabled: boolean;
  onStagingClick: (filePath: string) => void;
};

export function ChangedFileRow({
  changedFile,
  triagedFile,
  hasTriageRun,
  isSelected,
  isReviewed,
  onSelect,
  stagingAction,
  isStagingDisabled,
  onStagingClick,
}: ChangedFileRowProps) {
  const changeKindBadge = CHANGE_KIND_BADGES[changedFile.changeKind];
  const isExcluded = changedFile.diffKind === "excluded";
  const isBinary = changedFile.diffKind === "binary";
  const rowTitle = changedFile.previousPath
    ? `${changedFile.previousPath} → ${changedFile.path}`
    : changedFile.path;

  return (
    <li className={`group flex items-center ${isSelected ? "bg-blue-950/50" : "hover:bg-gray-800"}`}>
      <button
        type="button"
        title={rowTitle}
        onClick={() => onSelect(changedFile.path)}
        className="flex min-w-0 flex-1 items-center gap-2 py-1 pl-3 text-left text-sm"
      >
        {hasTriageRun &&
          (triagedFile ? (
            <ScoreBadge score={triagedFile.score} title={triagedFile.reason} />
          ) : (
            <span
              title="Changed since the last triage run"
              className="inline-flex h-5 w-6 shrink-0 items-center justify-center rounded border border-amber-400 text-[10px] font-semibold text-amber-400"
            >
              new
            </span>
          ))}
        <span title={changeKindBadge.label} className={`w-3 shrink-0 font-mono text-xs font-bold ${changeKindBadge.className}`}>
          {changeKindBadge.letter}
        </span>
        <FilePathLabel
          filePath={changedFile.path}
          fileNameClassName={isExcluded ? "text-gray-500 line-through" : "text-gray-100"}
          className={`flex-1 ${isReviewed ? "opacity-50" : ""}`}
        />
        {isExcluded || isBinary ? (
          <span className="shrink-0 rounded bg-gray-800 px-1.5 text-xs text-gray-400">{changedFile.diffKind}</span>
        ) : (
          <span className="shrink-0 font-mono text-xs">
            <span className="text-green-400">+{changedFile.additions}</span>{" "}
            <span className="text-red-400">−{changedFile.deletions}</span>
          </span>
        )}
        <span title={isReviewed ? "Reviewed" : undefined} className="w-3 shrink-0 text-xs font-bold text-green-400">
          {isReviewed ? "✓" : ""}
        </span>
      </button>
      {/* Shown on hover, like VS Code's Source Control, so the list stays quiet. */}
      <button
        type="button"
        disabled={isStagingDisabled}
        onClick={() => onStagingClick(changedFile.path)}
        title={stagingAction === "stage" ? "Stage this file" : "Unstage this file"}
        aria-label={`${stagingAction === "stage" ? "Stage" : "Unstage"} ${changedFile.path}`}
        className={`mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-sm text-gray-300 hover:bg-gray-700 hover:text-gray-100 disabled:opacity-40 ${
          isSelected ? "visible" : "invisible group-hover:visible focus:visible"
        }`}
      >
        {stagingAction === "stage" ? "+" : "−"}
      </button>
    </li>
  );
}
