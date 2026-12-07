import { useState } from "react";
import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { sortChangedFilesByTriage } from "../../triage/sortChangedFilesByTriage";
import { ChangedFileRow } from "./ChangedFileRow";
import { groupChangedFilesByStaging } from "./groupChangedFilesByStaging";

type StagingAction = "stage" | "unstage";

type ChangedFilesSidebarProps = {
  changedFiles: ChangedFile[];
  triagedFileByPath: ReadonlyMap<string, TriagedFile>;
  hasTriageRun: boolean;
  selectedFilePath: string | undefined;
  reviewedFilePaths: ReadonlySet<string>;
  isStagingPending: boolean;
  onFileSelect: (filePath: string) => void;
  onStagingChange: (
    stagingAction: StagingAction,
    paths: readonly string[],
  ) => void;
};

export function ChangedFilesSidebar({
  changedFiles,
  triagedFileByPath,
  hasTriageRun,
  selectedFilePath,
  reviewedFilePaths,
  isStagingPending,
  onFileSelect,
  onStagingChange,
}: ChangedFilesSidebarProps) {
  if (changedFiles.length === 0) {
    return (
      <p className="p-4 text-sm text-gray-400">
        No changes in the working tree.
      </p>
    );
  }

  const orderedChangedFiles = hasTriageRun
    ? sortChangedFilesByTriage(changedFiles, triagedFileByPath)
    : changedFiles;
  const { stagedFiles, unstagedFiles } =
    groupChangedFilesByStaging(orderedChangedFiles);
  const sharedRowProps = {
    triagedFileByPath,
    hasTriageRun,
    selectedFilePath,
    reviewedFilePaths,
    isStagingPending,
    onFileSelect,
  };

  return (
    <div className="py-1">
      {stagedFiles.length > 0 && (
        <ChangedFilesSection
          title="Staged Changes"
          files={stagedFiles}
          stagingAction="unstage"
          onStagingChange={onStagingChange}
          {...sharedRowProps}
        />
      )}
      <ChangedFilesSection
        title="Changes"
        files={unstagedFiles}
        stagingAction="stage"
        onStagingChange={onStagingChange}
        {...sharedRowProps}
      />
    </div>
  );
}

type ChangedFilesSectionProps = Omit<
  ChangedFilesSidebarProps,
  "changedFiles"
> & {
  title: string;
  files: ChangedFile[];
  stagingAction: StagingAction;
};

function ChangedFilesSection({
  title,
  files,
  stagingAction,
  triagedFileByPath,
  hasTriageRun,
  selectedFilePath,
  reviewedFilePaths,
  isStagingPending,
  onFileSelect,
  onStagingChange,
}: ChangedFilesSectionProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const allPaths = files.map((changedFile) => changedFile.path);

  return (
    <section className="mb-1">
      <div className="group flex items-center px-1 py-0.5 hover:bg-gray-800/60">
        <button
          type="button"
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex min-w-0 flex-1 items-center gap-1 text-left text-xs font-semibold uppercase tracking-wide text-gray-400"
        >
          <span className="w-4 text-center">{isCollapsed ? "▸" : "▾"}</span>
          {title}
        </button>
        {files.length > 0 && (
          <button
            type="button"
            disabled={isStagingPending}
            onClick={() => onStagingChange(stagingAction, allPaths)}
            title={
              stagingAction === "stage"
                ? "Stage all changes"
                : "Unstage all changes"
            }
            className="invisible mr-1 rounded px-1.5 font-mono text-sm text-gray-300 group-hover:visible hover:bg-gray-700 hover:text-gray-100 focus:visible disabled:opacity-40"
          >
            {stagingAction === "stage" ? "+" : "−"}
          </button>
        )}
        <span className="mr-2 rounded-full bg-gray-700 px-1.5 text-xs text-gray-200">
          {files.length}
        </span>
      </div>
      {!isCollapsed && (
        <ul>
          {files.length === 0 && (
            <li className="px-8 py-1 text-xs text-gray-500">
              Nothing left to stage.
            </li>
          )}
          {files.map((changedFile) => (
            <ChangedFileRow
              key={changedFile.path}
              changedFile={changedFile}
              triagedFile={triagedFileByPath.get(changedFile.path)}
              hasTriageRun={hasTriageRun}
              isSelected={changedFile.path === selectedFilePath}
              isReviewed={reviewedFilePaths.has(changedFile.path)}
              onSelect={onFileSelect}
              stagingAction={stagingAction}
              isStagingDisabled={isStagingPending}
              onStagingClick={(filePath) =>
                onStagingChange(stagingAction, [filePath])
              }
            />
          ))}
        </ul>
      )}
    </section>
  );
}
