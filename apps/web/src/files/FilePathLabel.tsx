type FilePathLabelProps = {
  filePath: string;
  fileNameClassName: string;
  className?: string;
};

// The folder gives way first, so the file name stays readable however deep it sits.
export function FilePathLabel({ filePath, fileNameClassName, className = "" }: FilePathLabelProps) {
  const lastSlashIndex = filePath.lastIndexOf("/");
  const directoryPath = filePath.slice(0, lastSlashIndex + 1);
  const fileName = filePath.slice(lastSlashIndex + 1);

  return (
    <span className={`flex min-w-0 ${className}`}>
      <span className="min-w-0 truncate text-gray-500">{directoryPath}</span>
      <span className={`max-w-full shrink-0 truncate ${fileNameClassName}`}>{fileName}</span>
    </span>
  );
}
