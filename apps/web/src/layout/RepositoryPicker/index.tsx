import { useState } from "react";
import { useRepositoryQuery } from "../../api/useRepositoryPicker";
import { ChevronDownIcon } from "../../ui/icons";
import { RepositoryPickerDialog } from "./RepositoryPickerDialog";

type RepositoryPickerProps = {
  repositoryName: string | undefined;
  // Opens the dialog on its own when the server was started outside a repository.
  isRepositoryUnavailable: boolean;
};

export function RepositoryPicker({
  repositoryName,
  isRepositoryUnavailable,
}: RepositoryPickerProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const repositoryQuery = useRepositoryQuery();
  const isShowingDialog =
    isDialogOpen || (isRepositoryUnavailable && !isDismissed);

  function closeDialog() {
    setIsDialogOpen(false);
    setIsDismissed(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsDialogOpen(true)}
        title={
          repositoryQuery.data
            ? `${repositoryQuery.data.repositoryPath} · click to change`
            : "Choose a repository"
        }
        className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-gray-100 hover:bg-gray-800"
      >
        <span className="truncate">
          {repositoryName ?? "Choose a repository"}
        </span>
        <ChevronDownIcon size={14} className="text-fg-muted" />
      </button>
      {isShowingDialog && (
        <RepositoryPickerDialog
          currentRepositoryPath={repositoryQuery.data?.repositoryPath}
          recentRepositoryPaths={
            repositoryQuery.data?.recentRepositoryPaths ?? []
          }
          onClose={closeDialog}
        />
      )}
    </>
  );
}
