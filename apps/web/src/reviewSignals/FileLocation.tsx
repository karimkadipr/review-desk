type FileLocationProps = {
  filePath: string;
  line?: number | null;
  openableFilePaths: ReadonlySet<string>;
  onFileOpen: (filePath: string) => void;
};

// A path with its line, as a link to the diff when the file has uncommitted changes, plain text otherwise.
export function FileLocation({ filePath, line, openableFilePaths, onFileOpen }: FileLocationProps) {
  const slashIndex = filePath.lastIndexOf("/");
  const locationText = (
    <>
      <span className="text-fg-muted">{filePath.slice(0, slashIndex + 1)}</span>
      <span className="text-gray-100">{filePath.slice(slashIndex + 1)}</span>
      {line ? <span className="text-fg-muted">:{line}</span> : null}
    </>
  );
  if (!openableFilePaths.has(filePath)) {
    return (
      <span className="min-w-0 truncate font-mono text-xs" title={`${filePath} (committed on this branch: no uncommitted diff to open)`}>
        {locationText}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onFileOpen(filePath)}
      title={`Open the diff of ${filePath}`}
      className="min-w-0 truncate text-left font-mono text-xs hover:underline"
    >
      {locationText}
    </button>
  );
}
