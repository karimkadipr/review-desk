import { useState } from "react";
import { useSettings } from "../../api/useSettings";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "../../ui/icons";
import { useCloseOnOutsideClick } from "../../ui/useCloseOnOutsideClick";

const MAXIMUM_SHOWN_BRANCHES = 200;

// The branches work is usually merged into, listed before the many feature branches.
const USUAL_BASE_BRANCH_NAMES = ["staging", "main", "master", "develop", "development", "dev"];

// The saved choice and the usual base branches first, then names that start with what was typed, then the rest; alphabetical within each.
function rankBranchNames(branchNames: readonly string[], normalizedSearch: string, savedBaseBranch: string | null) {
  const readRank = (branchName: string) => {
    const lowerName = branchName.toLowerCase();
    if (branchName === savedBaseBranch || USUAL_BASE_BRANCH_NAMES.includes(lowerName)) return 0;
    if (normalizedSearch !== "" && lowerName.startsWith(normalizedSearch)) return 1;
    return 2;
  };
  return [...branchNames].sort(
    (firstName, secondName) => readRank(firstName) - readRank(secondName) || firstName.localeCompare(secondName),
  );
}

// The base branch, changed where it is shown: a searchable list of the repository's branches. Picking one applies it
// at once (saved for this repository, as in Settings), and every branch-wide view reloads for the new comparison.
export function BaseBranchPicker({ shownBaseRef }: { shownBaseRef: string }) {
  const { settingsQuery, settingsMutation } = useSettings();
  const menuRef = useCloseOnOutsideClick();
  const [searchText, setSearchText] = useState("");
  const settingsResponse = settingsQuery.data;
  const savedBaseBranch = settingsResponse?.savedSettings.baseBranch ?? null;
  const normalizedSearch = searchText.trim().toLowerCase();
  const matchingBranchNames = rankBranchNames(
    (settingsResponse?.branchNames ?? []).filter((branchName) => branchName.toLowerCase().includes(normalizedSearch)),
    normalizedSearch,
    savedBaseBranch,
  );
  // Set when the saved base couldn't be used as it is (e.g. it already contains this branch): says what was used.
  const comparisonNote = settingsResponse?.branchComparison.note ?? null;

  function pickBaseBranch(baseBranch: string | null) {
    if (menuRef.current) menuRef.current.open = false;
    setSearchText("");
    if (baseBranch === savedBaseBranch) return;
    settingsMutation.mutate({ baseBranch });
  }

  return (
    <details
      ref={menuRef}
      className="relative"
      onToggle={(toggleEvent) => {
        if (toggleEvent.currentTarget.open) toggleEvent.currentTarget.querySelector("input")?.focus();
      }}
    >
      <summary
        title="Change the branch this one is compared with"
        className="flex cursor-pointer list-none items-center gap-1 rounded-md border border-border-default px-1.5 py-0.5 font-mono text-gray-100 hover:bg-gray-800 [&::-webkit-details-marker]:hidden"
      >
        {settingsMutation.isPending ? "Switching…" : shownBaseRef}
        <ChevronDownIcon size={12} />
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-80 rounded-md border border-border-default bg-canvas-subtle font-sans shadow-xl shadow-black/50">
        <div className="border-b border-border-muted p-2">
          <p className="px-1 pb-2 text-xs font-semibold text-gray-100">Compare with</p>
          <label className="flex h-7 items-center gap-2 rounded-md border border-border-default bg-canvas px-2 focus-within:border-accent-fg">
            <SearchIcon size={13} className="text-fg-muted" />
            <input
              value={searchText}
              onChange={(changeEvent) => setSearchText(changeEvent.target.value)}
              onKeyDown={(keyboardEvent) => {
                if (keyboardEvent.key === "Enter" && matchingBranchNames[0]) pickBaseBranch(matchingBranchNames[0]);
                if (keyboardEvent.key === "Escape" && menuRef.current) menuRef.current.open = false;
              }}
              placeholder="Find a branch"
              className="min-w-0 flex-1 bg-transparent text-xs text-gray-100 placeholder:text-fg-muted focus:outline-none"
            />
          </label>
        </div>
        {comparisonNote && (
          <p className="border-b border-border-muted bg-attention-fg/10 px-3 py-2 text-xs text-attention-fg">{comparisonNote}</p>
        )}
        <ul className="max-h-72 overflow-auto py-1 text-xs">
          {normalizedSearch === "" && (
            <BranchOption
              label={`Automatic${settingsResponse?.defaultBaseBranch ? ` (${settingsResponse.defaultBaseBranch})` : ""}`}
              hint="staging, main or master"
              isSelected={savedBaseBranch === null}
              isMonospace={false}
              onPick={() => pickBaseBranch(null)}
            />
          )}
          {matchingBranchNames.slice(0, MAXIMUM_SHOWN_BRANCHES).map((branchName) => (
            <BranchOption
              key={branchName}
              label={branchName}
              isSelected={branchName === savedBaseBranch}
              isMonospace
              onPick={() => pickBaseBranch(branchName)}
            />
          ))}
          {settingsResponse && matchingBranchNames.length === 0 && (
            <li className="px-3 py-2 text-fg-muted">No branch matches "{searchText.trim()}".</li>
          )}
          {!settingsResponse && <li className="px-3 py-2 text-fg-muted">Reading the branches…</li>}
        </ul>
        {settingsMutation.error && (
          <p className="border-t border-border-muted px-3 py-2 text-xs text-danger-fg">{settingsMutation.error.message}</p>
        )}
      </div>
    </details>
  );
}

type BranchOptionProps = { label: string; hint?: string; isSelected: boolean; isMonospace: boolean; onPick: () => void };

function BranchOption({ label, hint, isSelected, isMonospace, onPick }: BranchOptionProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-gray-800 ${isSelected ? "text-gray-50" : "text-gray-300"}`}
      >
        <span className="w-3 shrink-0 text-accent-fg">{isSelected && <CheckIcon size={12} strokeWidth={2.5} />}</span>
        <span className={`min-w-0 flex-1 truncate ${isMonospace ? "font-mono" : ""}`} title={label}>
          {label}
        </span>
        {hint && <span className="shrink-0 text-fg-muted">{hint}</span>}
      </button>
    </li>
  );
}
