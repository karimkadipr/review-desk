import { useState } from "react";
import { useSettings } from "../api/useSettings";
import { BranchComparisonLine } from "../bigPicture/BranchRunHeader";

// Per-repository settings, kept in the repository's .reviewdesk folder.
export function SettingsTab() {
  const { settingsQuery, settingsMutation } = useSettings();
  const settingsResponse = settingsQuery.data;
  const [draftBaseBranch, setDraftBaseBranch] = useState<string | null>(null);

  if (settingsQuery.isPending) return <p className="p-6 text-fg-muted">Reading settings…</p>;
  if (!settingsResponse) {
    return <p className="p-6 text-danger-fg">Couldn't load the settings: {settingsQuery.error?.message}</p>;
  }

  const savedBaseBranch = settingsResponse.savedSettings.baseBranch;
  const editedBaseBranch = draftBaseBranch ?? savedBaseBranch ?? "";
  const isAutomatic = editedBaseBranch.trim() === "";
  const hasUnsavedChanges = editedBaseBranch.trim() !== (savedBaseBranch ?? "");
  const isUnknownBranch = !isAutomatic && !settingsResponse.branchNames.includes(editedBaseBranch.trim());

  function saveBaseBranch() {
    settingsMutation.mutate(
      { baseBranch: isAutomatic ? null : editedBaseBranch.trim() },
      { onSuccess: () => setDraftBaseBranch(null) },
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <h1 className="text-xl font-semibold text-gray-100">Settings</h1>
      <section className="rounded-md border border-border-default">
        <header className="border-b border-border-muted bg-canvas-subtle px-4 py-3">
          <h2 className="font-semibold text-gray-100">Base branch</h2>
          <p className="mt-1 text-sm text-fg-muted">
            The branch this work will be merged into. Overview, Understand and Risks cover everything since your branch
            left it: every commit plus uncommitted work, like a pull request. Files still shows only uncommitted changes.
          </p>
        </header>
        <div className="space-y-3 px-4 py-4">
          <label className="block space-y-1.5">
            <span className="block text-sm font-medium text-gray-100">Branch name</span>
            <input
              list="reviewdesk-branch-names"
              value={editedBaseBranch}
              onChange={(changeEvent) => setDraftBaseBranch(changeEvent.target.value)}
              placeholder={`Automatic: ${settingsResponse.defaultBaseBranch ?? "none found"}`}
              className="h-8 w-full max-w-sm rounded-md border border-border-default bg-canvas px-3 font-mono text-sm text-gray-100 placeholder:font-sans placeholder:text-fg-muted focus:border-accent-fg focus:ring-1 focus:ring-accent-fg focus:outline-none"
            />
            <datalist id="reviewdesk-branch-names">
              {settingsResponse.branchNames.map((branchName) => (
                <option key={branchName} value={branchName} />
              ))}
            </datalist>
          </label>
          <p className="text-sm text-fg-muted">
            Leave it empty to use staging, or main, or master: the first that exists
            {settingsResponse.defaultBaseBranch ? ` (here: ${settingsResponse.defaultBaseBranch})` : ""}. The remote
            copy (origin/…) is used when there is one, since that is what a pull request compares with.
          </p>
          {isUnknownBranch && <p className="text-sm text-attention-fg">No branch with this name in the repository.</p>}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={saveBaseBranch}
              disabled={!hasUnsavedChanges || settingsMutation.isPending}
              className="flex h-8 items-center rounded-md border border-white/10 bg-primary-button px-3 text-sm font-medium text-white hover:bg-primary-button-hover disabled:opacity-50"
            >
              {settingsMutation.isPending ? "Saving…" : "Save"}
            </button>
            {savedBaseBranch && !hasUnsavedChanges && (
              <button
                type="button"
                onClick={() => settingsMutation.mutate({ baseBranch: null })}
                className="flex h-8 items-center rounded-md border border-border-default bg-gray-900 px-3 text-sm font-medium text-gray-100 hover:bg-gray-800"
              >
                Use automatic
              </button>
            )}
            {settingsMutation.error && <span className="text-sm text-danger-fg">{settingsMutation.error.message}</span>}
          </div>
        </div>
        <div className="border-t border-border-muted pt-3">
          <BranchComparisonLine branchComparison={settingsResponse.branchComparison} />
        </div>
      </section>
    </div>
  );
}
