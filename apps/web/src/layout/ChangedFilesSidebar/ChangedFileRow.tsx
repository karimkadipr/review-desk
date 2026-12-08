import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { SCORE_TIER_STYLES } from "../../triage/constants";
import { findScoreTier } from "../../triage/findScoreTier";
import { ScoreBadge } from "../../triage/ScoreBadge";
import { AlertIcon, ChangeKindIcon, CheckIcon, FileIcon, MinusIcon, PlusIcon } from "../../ui/icons";
import { CHANGE_KIND_BADGES, SIDEBAR_INDENT_PIXELS } from "./constants";

type ChangedFileRowProps = {
  changedFile: ChangedFile;
  // How deep the row sits in the tree, counting from 1 so its icon lines up with its folder's name; 0 in the flat list.
  depth: number;
  // The tree shows only the name, since its folders are above it; the flat list adds the folder after it.
  isShowingDirectory: boolean;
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
  depth,
  isShowingDirectory,
  triagedFile,
  hasTriageRun,
  isSelected,
  isReviewed,
  onSelect,
  stagingAction,
  isStagingDisabled,
  onStagingClick,
}: ChangedFileRowProps) {
  const lastSlashIndex = changedFile.path.lastIndexOf("/");
  const fileName = changedFile.path.slice(lastSlashIndex + 1);
  const directoryPath = changedFile.path.slice(0, Math.max(lastSlashIndex, 0));
  const isExcluded = changedFile.diffKind === "excluded";
  const rowTitle = [
    changedFile.previousPath ? `${changedFile.previousPath} → ${changedFile.path}` : changedFile.path,
    CHANGE_KIND_BADGES[changedFile.changeKind].label,
    changedFile.diffKind === "text" ? `+${changedFile.additions} −${changedFile.deletions}` : changedFile.diffKind,
    isReviewed ? "Reviewed" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  // A reviewed file has been dealt with, so it drops its tint and only the badge keeps the colour.
  const scoreTierStyle = SCORE_TIER_STYLES[findScoreTier(triagedFile && !isReviewed ? triagedFile.score : null)];

  return (
    <li
      className={`group relative mx-2 flex h-8 items-center rounded-md ${
        isSelected
          ? "bg-selected before:absolute before:top-1.5 before:bottom-1.5 before:-left-2 before:w-1 before:rounded-full before:bg-accent-fg"
          : `${scoreTierStyle.tintClassName} ${scoreTierStyle.hoverTintClassName}`
      }`}
    >
      <button
        type="button"
        title={rowTitle}
        onClick={() => onSelect(changedFile.path)}
        style={{ paddingLeft: depth === 0 ? 8 : 4 + depth * SIDEBAR_INDENT_PIXELS }}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pr-1 text-left"
      >
        {isReviewed ? (
          <CheckIcon className="text-success-fg" aria-label="Reviewed" />
        ) : (
          <FileIcon className="text-fg-muted" />
        )}
        <span className={`min-w-0 truncate ${isReviewed ? "text-fg-muted" : "text-gray-100"} ${isExcluded ? "line-through" : ""}`}>
          {fileName}
          {isShowingDirectory && directoryPath && <span className="ml-2 text-xs text-fg-muted">{directoryPath}</span>}
        </span>
      </button>
      <span className="flex shrink-0 items-center gap-1.5 pr-2">
        {/* Shown on hover, like VS Code's Source Control, so the list stays quiet. */}
        <button
          type="button"
          disabled={isStagingDisabled}
          onClick={() => onStagingClick(changedFile.path)}
          title={stagingAction === "stage" ? "Stage this file" : "Unstage this file"}
          aria-label={`${stagingAction === "stage" ? "Stage" : "Unstage"} ${changedFile.path}`}
          className="hidden h-5 w-5 items-center justify-center rounded text-fg-muted group-hover:flex hover:bg-gray-700 hover:text-gray-100 focus:flex disabled:opacity-40"
        >
          {stagingAction === "stage" ? <PlusIcon size={14} /> : <MinusIcon size={14} />}
        </button>
        {triagedFile?.intentMatch === "beyond-request" && (
          <span title={`Goes beyond what you asked${triagedFile.intentNote ? `: ${triagedFile.intentNote}` : ""}`}>
            <AlertIcon size={14} className="text-attention-fg" aria-label="Goes beyond what you asked" />
          </span>
        )}
        {hasTriageRun &&
          (triagedFile ? (
            <ScoreBadge score={triagedFile.score} title={triagedFile.reason} />
          ) : (
            <ScoreBadge score={null} title="Changed since the last triage run" />
          ))}
        <ChangeKindIcon changeKind={changedFile.changeKind} size={14} />
      </span>
    </li>
  );
}
