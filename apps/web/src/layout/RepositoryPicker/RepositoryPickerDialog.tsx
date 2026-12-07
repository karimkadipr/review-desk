import { useEffect, useState, type FormEvent } from "react";
import {
  useFolderListingQuery,
  useRepositorySwitchMutation,
} from "../../api/useRepositoryPicker";

type RepositoryPickerDialogProps = {
  currentRepositoryPath: string | undefined;
  recentRepositoryPaths: readonly string[];
  onClose: () => void;
};

const PICKER_BUTTON_CLASS_NAME =
  "shrink-0 rounded border border-gray-600 bg-gray-800 px-3 py-1 text-sm font-medium text-gray-200 hover:bg-gray-700 disabled:opacity-40";

function isSamePath(firstPath: string, secondPath: string | undefined) {
  return (
    secondPath !== undefined &&
    firstPath.toLowerCase() === secondPath.toLowerCase()
  );
}

export function RepositoryPickerDialog({
  currentRepositoryPath,
  recentRepositoryPaths,
  onClose,
}: RepositoryPickerDialogProps) {
  const [typedPath, setTypedPath] = useState("");
  const [browsedFolderPath, setBrowsedFolderPath] = useState<string>();
  const folderListingQuery = useFolderListingQuery(browsedFolderPath, true);
  const repositorySwitchMutation = useRepositorySwitchMutation();
  const folderListing = folderListingQuery.data;
  const isSwitching =
    repositorySwitchMutation.isPending || repositorySwitchMutation.isSuccess;

  useEffect(() => {
    const closeOnEscape = (keyboardEvent: KeyboardEvent) => {
      if (keyboardEvent.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function switchRepository(repositoryPath: string) {
    if (!isSwitching) repositorySwitchMutation.mutate(repositoryPath);
  }

  function submitTypedPath(formEvent: FormEvent) {
    formEvent.preventDefault();
    if (typedPath.trim() !== "") switchRepository(typedPath);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-16"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Choose a repository"
        className="flex max-h-[80vh] w-[44rem] flex-col rounded-lg border border-gray-700 bg-gray-900 text-gray-100 shadow-2xl"
      >
        <div className="flex items-center border-b border-gray-800 px-4 py-3">
          <h2 className="text-base font-semibold">Choose a repository</h2>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto text-sm text-gray-400 hover:text-gray-100"
          >
            Close
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-4">
          <form onSubmit={submitTypedPath} className="flex gap-2">
            <input
              autoFocus
              value={typedPath}
              onChange={(changeEvent) => setTypedPath(changeEvent.target.value)}
              placeholder="Paste a folder path, e.g. C:\Users\you\code\my-app"
              className="min-w-0 flex-1 rounded border border-gray-700 bg-gray-950 px-3 py-1.5 font-mono text-sm text-gray-100 placeholder:text-gray-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSwitching || typedPath.trim() === ""}
              className={PICKER_BUTTON_CLASS_NAME}
            >
              Open
            </button>
          </form>

          {repositorySwitchMutation.isError && (
            <p className="rounded border border-red-800 bg-red-950/60 px-3 py-2 text-sm text-red-300">
              {repositorySwitchMutation.error.message}
            </p>
          )}
          {isSwitching && (
            <p className="text-sm text-gray-400">Opening the repository…</p>
          )}

          {recentRepositoryPaths.length > 0 && (
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Recent
              </h3>
              <ul className="divide-y divide-gray-800 rounded border border-gray-800">
                {recentRepositoryPaths.map((recentPath) => {
                  const isCurrent = isSamePath(
                    recentPath,
                    currentRepositoryPath,
                  );
                  return (
                    <li key={recentPath}>
                      <button
                        type="button"
                        disabled={isCurrent || isSwitching}
                        onClick={() => switchRepository(recentPath)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left font-mono text-sm text-gray-200 hover:bg-gray-800 disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <span className="truncate">{recentPath}</span>
                        {isCurrent && (
                          <span className="ml-auto shrink-0 font-sans text-xs text-blue-400">
                            current
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Browse
            </h3>
            <div className="flex items-center gap-2 rounded-t border border-b-0 border-gray-800 bg-gray-950 px-3 py-1.5">
              <button
                type="button"
                disabled={!folderListing?.parentFolderPath}
                onClick={() =>
                  folderListing?.parentFolderPath &&
                  setBrowsedFolderPath(folderListing.parentFolderPath)
                }
                className="shrink-0 rounded px-2 text-sm text-gray-300 hover:bg-gray-800 disabled:opacity-40"
                title="Parent folder"
              >
                ↑ Up
              </button>
              <span
                className="min-w-0 flex-1 truncate font-mono text-xs text-gray-400"
                title={folderListing?.folderPath}
              >
                {folderListing?.folderPath ?? "…"}
              </span>
              {folderListing?.isGitRepository && (
                <button
                  type="button"
                  disabled={
                    isSwitching ||
                    isSamePath(folderListing.folderPath, currentRepositoryPath)
                  }
                  onClick={() => switchRepository(folderListing.folderPath)}
                  className={PICKER_BUTTON_CLASS_NAME}
                >
                  Open this repository
                </button>
              )}
            </div>
            <div className="h-72 overflow-y-auto rounded-b border border-gray-800">
              {folderListingQuery.isPending && (
                <p className="p-3 text-sm text-gray-500">Reading the folder…</p>
              )}
              {folderListingQuery.isError && (
                <p className="p-3 text-sm text-red-300">
                  {folderListingQuery.error.message}
                </p>
              )}
              {folderListing && folderListing.subfolders.length === 0 && (
                <p className="p-3 text-sm text-gray-500">No subfolders.</p>
              )}
              <ul>
                {folderListing?.subfolders.map((subfolder) => (
                  <li
                    key={subfolder.path}
                    className="group flex items-center hover:bg-gray-800"
                  >
                    <button
                      type="button"
                      onClick={() => setBrowsedFolderPath(subfolder.path)}
                      className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1 text-left text-sm text-gray-200"
                    >
                      <span className="text-gray-500">▸</span>
                      <span className="truncate">{subfolder.name}</span>
                      {subfolder.isGitRepository && (
                        <span className="shrink-0 rounded bg-emerald-950 px-1.5 text-xs text-emerald-300">
                          git
                        </span>
                      )}
                    </button>
                    {subfolder.isGitRepository && (
                      <button
                        type="button"
                        disabled={
                          isSwitching ||
                          isSamePath(subfolder.path, currentRepositoryPath)
                        }
                        onClick={() => switchRepository(subfolder.path)}
                        className="mr-2 shrink-0 rounded px-2 py-0.5 text-xs font-medium text-blue-400 hover:bg-gray-700 disabled:opacity-40"
                      >
                        Open
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Click a folder to look inside it. Folders marked{" "}
              <span className="text-emerald-300">git</span> are repositories.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
