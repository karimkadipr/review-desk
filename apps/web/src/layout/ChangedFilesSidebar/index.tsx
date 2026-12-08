import { useState } from "react";
import type { ChangedFile, TriagedFile } from "@reviewdesk/shared";
import { buildFileTree, type FileTreeNode } from "../../files/buildFileTree";
import { sortChangedFilesByTriage } from "../../triage/sortChangedFilesByTriage";
import { SegmentedControl } from "../../ui/SegmentedControl";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FolderIcon,
  FolderOpenIcon,
  ListIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  TreeIcon,
} from "../../ui/icons";
import { useStoredChoice } from "../../ui/useStoredChoice";
import { ChangedFileRow } from "./ChangedFileRow";
import { SIDEBAR_INDENT_PIXELS } from "./constants";
import { groupChangedFilesByStaging } from "./groupChangedFilesByStaging";

type StagingAction = "stage" | "unstage";
type FileListLayout = "tree" | "list";

const FILE_LIST_LAYOUTS: readonly FileListLayout[] = ["tree", "list"];

type ChangedFilesSidebarProps = {
  changedFiles: ChangedFile[];
  triagedFileByPath: ReadonlyMap<string, TriagedFile>;
  hasTriageRun: boolean;
  selectedFilePath: string | undefined;
  reviewedFilePaths: ReadonlySet<string>;
  isStagingPending: boolean;
  onFileSelect: (filePath: string) => void;
  onStagingChange: (stagingAction: StagingAction, paths: readonly string[]) => void;
};

export function ChangedFilesSidebar(sidebarProps: ChangedFilesSidebarProps) {
  const { changedFiles, triagedFileByPath, hasTriageRun, onStagingChange } = sidebarProps;
  const [filterText, setFilterText] = useState("");
  const [fileListLayout, setFileListLayout] = useStoredChoice<FileListLayout>(
    "reviewdesk.fileListLayout",
    FILE_LIST_LAYOUTS,
    "tree",
  );

  if (changedFiles.length === 0) {
    return <p className="p-4 text-fg-muted">No changes in the working tree.</p>;
  }

  const normalizedFilterText = filterText.trim().toLowerCase();
  const filteredFiles = normalizedFilterText
    ? changedFiles.filter((changedFile) => changedFile.path.toLowerCase().includes(normalizedFilterText))
    : changedFiles;
  // The list follows triage's order once there is one: the files most worth reading come first.
  const orderedFiles = hasTriageRun ? sortChangedFilesByTriage(filteredFiles, triagedFileByPath) : filteredFiles;
  const { stagedFiles, unstagedFiles } = groupChangedFilesByStaging(orderedFiles);
  const sectionProps = { ...sidebarProps, fileListLayout, isFiltering: normalizedFilterText !== "" };

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 px-3 py-3">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Filter changed files</span>
          <SearchIcon size={14} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-fg-muted" />
          <input
            type="search"
            value={filterText}
            onChange={(changeEvent) => setFilterText(changeEvent.target.value)}
            placeholder="Filter changed files"
            className="h-7 w-full rounded-md border border-border-default bg-canvas pr-2 pl-7 text-xs text-gray-100 placeholder:text-fg-muted focus:border-accent-fg focus:outline-none focus:ring-1 focus:ring-accent-fg"
          />
        </label>
        <SegmentedControl
          ariaLabel="File list layout"
          value={fileListLayout}
          onChange={setFileListLayout}
          options={[
            { value: "tree", label: <TreeIcon size={14} />, title: "Show as a folder tree" },
            {
              value: "list",
              label: <ListIcon size={14} />,
              title: hasTriageRun ? "Show as a list, most important first" : "Show as a list",
            },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {filteredFiles.length === 0 && <p className="px-4 py-2 text-xs text-fg-muted">No changed file matches.</p>}
        {stagedFiles.length > 0 && (
          <ChangedFilesSection
            title="Staged"
            files={stagedFiles}
            stagingAction="unstage"
            {...sectionProps}
            onStagingChange={onStagingChange}
          />
        )}
        {(unstagedFiles.length > 0 || stagedFiles.length === 0) && filteredFiles.length > 0 && (
          <ChangedFilesSection
            title={stagedFiles.length > 0 ? "Not staged" : "Changes"}
            files={unstagedFiles}
            stagingAction="stage"
            {...sectionProps}
            onStagingChange={onStagingChange}
          />
        )}
      </div>
    </div>
  );
}

type ChangedFilesSectionProps = Omit<ChangedFilesSidebarProps, "changedFiles"> & {
  title: string;
  files: ChangedFile[];
  stagingAction: StagingAction;
  fileListLayout: FileListLayout;
  isFiltering: boolean;
};

function ChangedFilesSection(sectionProps: ChangedFilesSectionProps) {
  const { title, files, stagingAction, isStagingPending, onStagingChange, fileListLayout } = sectionProps;
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <section className="mt-1">
      <div className="group mx-2 flex h-7 items-center rounded-md pr-2 hover:bg-gray-800/70">
        <button
          type="button"
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex h-full min-w-0 flex-1 items-center gap-1 pl-1 text-left text-xs font-semibold text-fg-muted"
        >
          {isCollapsed ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
          {title}
          <span className="ml-1 rounded-full bg-neutral-muted px-1.5 font-medium text-gray-300">{files.length}</span>
        </button>
        {files.length > 0 && (
          <button
            type="button"
            disabled={isStagingPending}
            onClick={() => onStagingChange(stagingAction, files.map((changedFile) => changedFile.path))}
            title={stagingAction === "stage" ? "Stage all" : "Unstage all"}
            aria-label={stagingAction === "stage" ? "Stage all" : "Unstage all"}
            className="hidden h-5 w-5 items-center justify-center rounded text-fg-muted group-hover:flex hover:bg-gray-700 hover:text-gray-100 focus:flex disabled:opacity-40"
          >
            {stagingAction === "stage" ? <PlusIcon size={14} /> : <MinusIcon size={14} />}
          </button>
        )}
      </div>
      {!isCollapsed && (
        <ul>
          {files.length === 0 && <li className="px-8 py-1 text-xs text-fg-muted">Nothing left to stage.</li>}
          {fileListLayout === "list"
            ? files.map((changedFile) => (
                <SidebarFileRow key={changedFile.path} changedFile={changedFile} depth={0} isShowingDirectory {...sectionProps} />
              ))
            : buildFileTree(files, (changedFile) => changedFile.path).map((fileTreeNode) => (
                <FileTreeItem key={fileTreeNode.path} fileTreeNode={fileTreeNode} depth={0} {...sectionProps} />
              ))}
        </ul>
      )}
    </section>
  );
}

type FileTreeItemProps = ChangedFilesSectionProps & { fileTreeNode: FileTreeNode<ChangedFile>; depth: number };

function FileTreeItem({ fileTreeNode, depth, ...sectionProps }: FileTreeItemProps) {
  const [isFolderCollapsed, setIsFolderCollapsed] = useState(false);

  if (fileTreeNode.kind === "file") {
    return <SidebarFileRow changedFile={fileTreeNode.file} depth={depth} isShowingDirectory={false} {...sectionProps} />;
  }
  // A filter shows every match, so folders open while one is typed.
  const isShowingChildren = !isFolderCollapsed || sectionProps.isFiltering;
  return (
    <li>
      <button
        type="button"
        aria-expanded={isShowingChildren}
        onClick={() => setIsFolderCollapsed(!isFolderCollapsed)}
        title={fileTreeNode.path}
        style={{ paddingLeft: depth * SIDEBAR_INDENT_PIXELS }}
        className="mx-2 flex h-8 w-[calc(100%-1rem)] items-center gap-1 rounded-md pr-2 text-left text-gray-300 hover:bg-gray-800/70"
      >
        <span className="flex w-4 justify-center text-fg-muted">
          {isShowingChildren ? <ChevronDownIcon size={12} /> : <ChevronRightIcon size={12} />}
        </span>
        {isShowingChildren ? (
          <FolderOpenIcon className="text-fg-muted" />
        ) : (
          <FolderIcon className="text-fg-muted" />
        )}
        <span className="ml-1 min-w-0 truncate">{fileTreeNode.name}</span>
      </button>
      {isShowingChildren && (
        <ul>
          {fileTreeNode.children.map((childNode) => (
            <FileTreeItem key={childNode.path} fileTreeNode={childNode} depth={depth + 1} {...sectionProps} />
          ))}
        </ul>
      )}
    </li>
  );
}

type SidebarFileRowProps = ChangedFilesSectionProps & {
  changedFile: ChangedFile;
  depth: number;
  isShowingDirectory: boolean;
};

function SidebarFileRow({
  changedFile,
  depth,
  isShowingDirectory,
  triagedFileByPath,
  hasTriageRun,
  selectedFilePath,
  reviewedFilePaths,
  isStagingPending,
  onFileSelect,
  stagingAction,
  onStagingChange,
}: SidebarFileRowProps) {
  return (
    <ChangedFileRow
      changedFile={changedFile}
      // In the tree a file sits under its folder's chevron, so it steps in one level more than the folder's icon.
      depth={isShowingDirectory ? 0 : depth + 1}
      isShowingDirectory={isShowingDirectory}
      triagedFile={triagedFileByPath.get(changedFile.path)}
      hasTriageRun={hasTriageRun}
      isSelected={changedFile.path === selectedFilePath}
      isReviewed={reviewedFilePaths.has(changedFile.path)}
      onSelect={onFileSelect}
      stagingAction={stagingAction}
      isStagingDisabled={isStagingPending}
      onStagingClick={(filePath) => onStagingChange(stagingAction, [filePath])}
    />
  );
}
