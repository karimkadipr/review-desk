import { useEffect, type ReactNode } from "react";
import { XIcon } from "../ui/icons";

type FileSidePanelProps = {
  filePath: string;
  onOpenInDiffTab: () => void;
  onClose: () => void;
  // The file's review: what the Diff tab shows for it.
  children: ReactNode;
};

// A file opened from a list (Triage, Learn), docked beside it rather than replacing it, so the list keeps its scroll
// position and the next file is one click away.
export function FileSidePanel({ filePath, onOpenInDiffTab, onClose, children }: FileSidePanelProps) {
  useEffect(() => {
    function closeOnEscape(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === "Escape" && !keyboardEvent.defaultPrevented) onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <aside aria-label={`Changes in ${filePath}`} className="flex w-1/2 min-w-[440px] shrink-0 flex-col border-l border-border-default bg-canvas">
      <header className="flex shrink-0 items-center gap-2 border-b border-border-muted bg-canvas-subtle px-3 py-1.5">
        <p className="min-w-0 truncate font-mono text-xs text-fg-muted" title={filePath}>
          {filePath}
        </p>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenInDiffTab}
            title="Show this file in the Diff tab, with the file list beside it"
            className="rounded-md px-2 py-1 text-xs text-accent-fg hover:bg-gray-800"
          >
            Open in Diff tab
          </button>
          <button
            type="button"
            aria-label="Close"
            title="Close (Esc)"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-fg-muted hover:bg-gray-800 hover:text-gray-100"
          >
            <XIcon />
          </button>
        </div>
      </header>
      {/* Keyed by file, so each file opens at its top. */}
      <div key={filePath} className="min-h-0 flex-1 overflow-auto">
        {children}
      </div>
    </aside>
  );
}
