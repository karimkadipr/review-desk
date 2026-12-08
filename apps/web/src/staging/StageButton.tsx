import type { StagingState } from "@reviewdesk/shared";
import { CheckIcon, PlusIcon } from "../ui/icons";

type StageButtonProps = {
  stagingState: StagingState;
  isPending: boolean;
  onStagedChange: (isStaged: boolean) => void;
};

// Staging is how a file is marked reviewed: a staged file is one the reviewer has accepted. Clicking a staged file unstages it.
export function StageButton({ stagingState, isPending, onStagedChange }: StageButtonProps) {
  const isStaged = stagingState === "staged";
  const label = isStaged ? "Staged" : stagingState === "partially-staged" ? "Stage rest" : "Stage";
  return (
    <button
      type="button"
      disabled={isPending}
      aria-pressed={isStaged}
      onClick={() => onStagedChange(!isStaged)}
      title={
        isStaged
          ? "Reviewed and staged. Click to unstage."
          : stagingState === "partially-staged"
            ? "Part of this file is staged. Stage the rest to mark it reviewed."
            : "Stage this file to mark it reviewed"
      }
      className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs select-none disabled:opacity-50 ${
        isStaged
          ? "border-transparent text-success-fg hover:border-border-default hover:bg-canvas-subtle"
          : "border-border-default text-gray-300 hover:bg-canvas-subtle hover:text-gray-100"
      }`}
    >
      {isStaged ? <CheckIcon /> : <PlusIcon />}
      {label}
    </button>
  );
}
