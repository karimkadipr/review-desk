import type { ChangedFile, DiffKind, TriagedFile } from "@reviewdesk/shared";
import { useFileDiffQuery } from "../api/useFileDiffQuery";
import { ReviewedCheckbox } from "../review/ReviewedCheckbox";
import { TriageReasoning } from "../triage/TriageReasoning";

type DiffLineKind = "header" | "hunk" | "addition" | "deletion" | "context";

const DIFF_LINE_CLASS_NAMES: Record<DiffLineKind, string> = {
  header: "text-gray-400",
  hunk: "bg-blue-950/40 text-blue-300",
  addition: "bg-green-950/50 text-green-200",
  deletion: "bg-red-950/50 text-red-200",
  context: "text-gray-300",
};

const NON_TEXT_DIFF_MESSAGES: Record<Exclude<DiffKind, "text">, string> = {
  binary: "Binary file: there is no text diff to show.",
  excluded: "Excluded: this path matches the secrets denylist, so its content is never read or sent anywhere.",
  "too-large": "This diff is too large to show.",
  unreadable: "This file couldn't be read. It may have been deleted or locked since the last refresh.",
};

type DiffTabProps = {
  selectedChangedFile: ChangedFile | undefined;
  selectedTriagedFile: TriagedFile | undefined;
  hasTriageRun: boolean;
  isSelectedFileReviewed: boolean;
  onFileReviewedChange: (filePath: string, isReviewed: boolean) => void;
};

export function DiffTab({
  selectedChangedFile,
  selectedTriagedFile,
  hasTriageRun,
  isSelectedFileReviewed,
  onFileReviewedChange,
}: DiffTabProps) {
  if (!selectedChangedFile) {
    return <p className="p-6 text-sm text-gray-400">Select a file in the sidebar to see its diff.</p>;
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-4 border-b border-gray-800 px-4 py-2">
        <p className="min-w-0 flex-1 truncate font-mono text-sm text-gray-200" title={selectedChangedFile.path}>
          {selectedChangedFile.previousPath && (
            <span className="text-gray-500">{selectedChangedFile.previousPath} → </span>
          )}
          {selectedChangedFile.path}
        </p>
        <ReviewedCheckbox
          isReviewed={isSelectedFileReviewed}
          onReviewedChange={(isNowReviewed) => onFileReviewedChange(selectedChangedFile.path, isNowReviewed)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <TriageReasoning triagedFile={selectedTriagedFile} hasTriageRun={hasTriageRun} />
        <FileDiff key={selectedChangedFile.path} changedFile={selectedChangedFile} />
      </div>
    </div>
  );
}

function FileDiff({ changedFile }: { changedFile: ChangedFile }) {
  const fileDiffQuery = useFileDiffQuery(changedFile);

  if (changedFile.diffKind !== "text") {
    return <p className="p-6 text-sm text-gray-400">{NON_TEXT_DIFF_MESSAGES[changedFile.diffKind]}</p>;
  }
  if (fileDiffQuery.isPending) return <p className="p-6 text-sm text-gray-400">Loading diff…</p>;
  if (fileDiffQuery.isError) return <p className="p-6 text-sm text-red-400">{fileDiffQuery.error.message}</p>;

  const diffText = fileDiffQuery.data.diffText ?? "";
  if (diffText === "") {
    return <p className="p-6 text-sm text-gray-400">No content changes (for example, a mode-only change).</p>;
  }

  return (
    <pre className="overflow-x-auto py-2 font-mono text-xs leading-5">
      {classifyDiffLines(diffText)
        .filter(({ diffLineKind }) => diffLineKind !== "header")
        .map(({ diffLine, diffLineKind }, lineIndex) => (
        <div key={lineIndex} className={`px-4 whitespace-pre ${DIFF_LINE_CLASS_NAMES[diffLineKind]}`}>
          {diffLine || " "}
        </div>
      ))}
    </pre>
  );
}

// Header lines ("diff --git", "index", "---", "+++") are Git plumbing the reader doesn't need, so they are not shown.
// "---"/"+++" are file headers before the first hunk but deleted/added lines inside one.
function classifyDiffLines(diffText: string) {
  let isInsideHunk = false;
  const diffLines = diffText.endsWith("\n") ? diffText.slice(0, -1).split("\n") : diffText.split("\n");

  return diffLines.map((diffLine) => {
    let diffLineKind: DiffLineKind;
    if (diffLine.startsWith("diff --git ")) {
      isInsideHunk = false;
      diffLineKind = "header";
    } else if (diffLine.startsWith("@@")) {
      isInsideHunk = true;
      diffLineKind = "hunk";
    } else if (!isInsideHunk) {
      diffLineKind = "header";
    } else if (diffLine.startsWith("+")) {
      diffLineKind = "addition";
    } else if (diffLine.startsWith("-")) {
      diffLineKind = "deletion";
    } else {
      diffLineKind = "context";
    }
    return { diffLine, diffLineKind };
  });
}
