import { FileIcon } from "../ui/icons";

type FileChipProps = {
  filePath: string;
  // Files whose diff can be opened: the branch's changed files in the branch-wide views. The rest are plain paths.
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
};

export function FileChip({ filePath, openableFilePaths, onFileOpen }: FileChipProps) {
  const chipContent = (
    <>
      <FileIcon size={12} className="shrink-0 text-fg-muted" />
      <span className="truncate">{filePath}</span>
    </>
  );
  const chipClassName = "inline-flex max-w-full items-center gap-1 rounded-md border border-border-default px-1.5 py-0.5 font-mono text-xs";
  if (!openableFilePaths.has(filePath)) {
    return (
      <span className={`${chipClassName} text-gray-300`} title={`${filePath} (not changed on this branch: no diff to open)`}>
        {chipContent}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onFileOpen(filePath)}
      title={`Open the diff of ${filePath}`}
      className={`${chipClassName} text-accent-fg hover:bg-canvas-subtle hover:underline`}
    >
      {chipContent}
    </button>
  );
}
