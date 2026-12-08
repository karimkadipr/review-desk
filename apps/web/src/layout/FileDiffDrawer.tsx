import { useEffect, useMemo } from "react";
import type { BranchChangedFile } from "@reviewdesk/shared";
import { useBranchFileDiffQuery } from "../api/useBranchFileDiffQuery";
import { DiffTable, type DiffViewMode } from "../diff/DiffTable";
import { findHighlightLanguageForPath } from "../diff/highlightCodeLine";
import { parseUnifiedDiff } from "../diff/parseUnifiedDiff";
import { CopyPathButton, DIFF_VIEW_MODES, Diffstat, NON_TEXT_DIFF_MESSAGES } from "../tabs/DiffTab";
import { ArrowRightIcon, ChangeKindIcon, XIcon } from "../ui/icons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { useStoredChoice } from "../ui/useStoredChoice";

type FileDiffDrawerProps = {
  branchChangedFile: BranchChangedFile;
  // Only a file with uncommitted changes is in Files, where it can be staged.
  canOpenInFiles: boolean;
  onOpenInFiles: () => void;
  onClose: () => void;
};

// A file's whole change on this branch, committed and uncommitted, beside the view that mentioned it, so reading the
// code doesn't lose the place in a decision, flow or risk.
export function FileDiffDrawer({ branchChangedFile, canOpenInFiles, onOpenInFiles, onClose }: FileDiffDrawerProps) {
  const [diffViewMode, setDiffViewMode] = useStoredChoice<DiffViewMode>("reviewdesk.diffViewMode", DIFF_VIEW_MODES, "unified");

  useEffect(() => {
    function closeOnEscape(keyboardEvent: KeyboardEvent) {
      if (keyboardEvent.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button type="button" aria-label="Close the diff" onClick={onClose} className="absolute inset-0 cursor-default bg-black/40" />
      <aside
        role="dialog"
        aria-label={`Diff of ${branchChangedFile.path}`}
        className="relative flex h-full w-[min(960px,70vw)] flex-col border-l border-border-default bg-canvas shadow-2xl"
      >
        <header className="flex shrink-0 items-center gap-2 border-b border-border-default bg-canvas-subtle px-3 py-2">
          <ChangeKindIcon changeKind={branchChangedFile.changeKind} />
          <Diffstat additions={branchChangedFile.additions} deletions={branchChangedFile.deletions} />
          <p className="min-w-0 truncate font-mono text-xs text-gray-100" title={branchChangedFile.path}>
            {branchChangedFile.previousPath && <span className="text-fg-muted">{branchChangedFile.previousPath} → </span>}
            {branchChangedFile.path}
          </p>
          <CopyPathButton filePath={branchChangedFile.path} />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <SegmentedControl
              ariaLabel="Diff layout"
              value={diffViewMode}
              onChange={setDiffViewMode}
              options={[
                { value: "unified", label: "Unified", title: "Show old and new lines in one column" },
                { value: "split", label: "Split", title: "Show old and new lines side by side" },
              ]}
            />
            {canOpenInFiles && (
              <button
                type="button"
                onClick={onOpenInFiles}
                title="Open this file's uncommitted changes in Files, where it can be staged"
                className="flex items-center gap-1 rounded-md border border-border-default px-2 py-1 text-xs text-gray-100 hover:bg-gray-800"
              >
                Open in Files <ArrowRightIcon size={12} />
              </button>
            )}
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
        <p className="shrink-0 border-b border-border-muted px-3 py-1.5 text-xs text-fg-muted">
          Everything this branch changed in the file, committed and uncommitted.
        </p>
        <div className="min-h-0 flex-1 overflow-auto">
          <BranchFileDiff key={branchChangedFile.path} branchChangedFile={branchChangedFile} diffViewMode={diffViewMode} />
        </div>
      </aside>
    </div>
  );
}

function DrawerMessage({ children, isError = false }: { children: string; isError?: boolean }) {
  return <p className={`px-4 py-6 text-center ${isError ? "text-danger-fg" : "text-fg-muted"}`}>{children}</p>;
}

function BranchFileDiff({ branchChangedFile, diffViewMode }: { branchChangedFile: BranchChangedFile; diffViewMode: DiffViewMode }) {
  const fileDiffQuery = useBranchFileDiffQuery(branchChangedFile);
  const diffText = fileDiffQuery.data?.diffText ?? "";
  const hunks = useMemo(() => parseUnifiedDiff(diffText), [diffText]);

  if (branchChangedFile.diffKind !== "text") return <DrawerMessage>{NON_TEXT_DIFF_MESSAGES[branchChangedFile.diffKind]}</DrawerMessage>;
  if (fileDiffQuery.isPending) return <DrawerMessage>Loading diff…</DrawerMessage>;
  if (fileDiffQuery.isError) return <DrawerMessage isError>{fileDiffQuery.error.message}</DrawerMessage>;
  if (hunks.length === 0) return <DrawerMessage>No content changes, for example a mode-only change.</DrawerMessage>;
  return <DiffTable hunks={hunks} languageName={findHighlightLanguageForPath(branchChangedFile.path)} diffViewMode={diffViewMode} />;
}
