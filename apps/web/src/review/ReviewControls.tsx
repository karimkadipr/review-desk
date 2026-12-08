import { useEffect, useRef } from "react";
import { CheckIcon, SyncIcon } from "../ui/icons";
import type { ItemReviewStatus } from "./reviewItems";

const STATUS_TITLES: Record<ItemReviewStatus, string> = {
  unreviewed: "Not reviewed yet",
  reviewed: "Reviewed",
  changed: "Reviewed, but its files changed since",
};

// The mark beside an item in a list: an empty ring, a green tick, or an amber ring once its files changed.
export function ReviewStatusMark({ status, className = "" }: { status: ItemReviewStatus; className?: string }) {
  if (status === "reviewed") {
    return (
      <span
        title={STATUS_TITLES.reviewed}
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success-fg text-canvas ${className}`}
      >
        <CheckIcon size={11} strokeWidth={2.5} />
      </span>
    );
  }
  return (
    <span
      title={STATUS_TITLES[status]}
      className={`h-4 w-4 shrink-0 rounded-full border-[1.5px] border-dashed ${
        status === "changed" ? "border-attention-fg" : "border-gray-600"
      } ${className}`}
    />
  );
}

type ReviewToggleButtonProps = {
  status: ItemReviewStatus;
  onReviewedChange: (isReviewed: boolean) => void;
  // Shows "R" as the shortcut, for the item open in a list-and-panel view.
  hasShortcut?: boolean;
  size?: "regular" | "small";
};

// Marks the item reviewed, or takes the mark back. A changed item asks to be marked again.
export function ReviewToggleButton({ status, onReviewedChange, hasShortcut = false, size = "regular" }: ReviewToggleButtonProps) {
  const sizeClasses = size === "small" ? "gap-1 px-2 py-0.5 text-xs" : "gap-1.5 px-3 py-1 text-sm";
  const shortcutHint = hasShortcut ? <kbd className="ml-1 rounded border border-current/30 px-1 font-sans text-[10px] opacity-70">R</kbd> : null;
  if (status === "reviewed") {
    return (
      <button
        type="button"
        onClick={() => onReviewedChange(false)}
        title="Marked reviewed. Click to unmark."
        className={`group flex shrink-0 items-center rounded-md border border-success-fg/50 bg-success-fg/15 font-medium text-success-fg hover:bg-success-fg/25 ${sizeClasses}`}
      >
        <CheckIcon size={size === "small" ? 11 : 13} strokeWidth={2.5} />
        <span className="group-hover:hidden">Reviewed</span>
        <span className="hidden group-hover:inline">Unmark</span>
        {shortcutHint}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onReviewedChange(true)}
      title={status === "changed" ? "Its files changed since you reviewed it" : "Mark as reviewed"}
      className={`flex shrink-0 items-center rounded-md border font-medium ${sizeClasses} ${
        status === "changed"
          ? "border-attention-fg/60 bg-attention-fg/10 text-attention-fg hover:bg-attention-fg/20"
          : "border-border-default bg-gray-800/60 text-gray-200 hover:bg-gray-800"
      }`}
    >
      {status === "changed" ? <SyncIcon size={size === "small" ? 11 : 13} /> : <CheckIcon size={size === "small" ? 11 : 13} />}
      {status === "changed" ? "Changed · review again" : "Mark as reviewed"}
      {shortcutHint}
    </button>
  );
}

// "4 of 12 reviewed" over a thin green bar, for the top of a list.
export function ReviewProgress({ reviewedCount, totalCount }: { reviewedCount: number; totalCount: number }) {
  if (totalCount === 0) return null;
  const isDone = reviewedCount === totalCount;
  return (
    <div className="space-y-1">
      <p className={`flex items-center gap-1.5 text-xs tabular-nums ${isDone ? "text-success-fg" : "text-fg-muted"}`}>
        {isDone && <CheckIcon size={12} strokeWidth={2.5} />}
        {isDone ? `All ${totalCount} reviewed` : `${reviewedCount} of ${totalCount} reviewed`}
      </p>
      <span className="block h-1 overflow-hidden rounded-full bg-gray-800">
        <span
          className="block h-full rounded-full bg-success-fg transition-[width] duration-300"
          style={{ width: `${(reviewedCount / totalCount) * 100}%` }}
        />
      </span>
    </div>
  );
}

// R toggles the open item's mark, unless the reviewer is typing.
export function useReviewShortcut(onToggle: (() => void) | undefined) {
  const onToggleRef = useRef(onToggle);
  onToggleRef.current = onToggle;
  useEffect(() => {
    function handleKeyDown(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key !== "r" && keyboardEvent.key !== "R") return;
      if (keyboardEvent.ctrlKey || keyboardEvent.metaKey || keyboardEvent.altKey || keyboardEvent.repeat) return;
      const target = keyboardEvent.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (!onToggleRef.current) return;
      keyboardEvent.preventDefault();
      onToggleRef.current();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
