import type { BranchComparison } from "@reviewdesk/shared";
import { AlertIcon, BranchIcon, ChevronDownIcon } from "../../ui/icons";

type ComparisonSummaryProps = {
  branchComparison: BranchComparison;
  // Files never compares with a base: it lists the uncommitted changes only.
  isUncommittedOnly: boolean;
  onBaseChange: () => void;
};

// What the views below are made from, always in sight: the branch, the base it is compared with (a click away from
// changing), and why that base was swapped when it was.
export function ComparisonSummary({ branchComparison, isUncommittedOnly, onBaseChange }: ComparisonSummaryProps) {
  const { currentBranchName, baseRef, mergeBaseCommit, commits, changedFileCount, note } = branchComparison;
  if (isUncommittedOnly) {
    return (
      <p className="flex min-w-0 items-center gap-1.5 text-xs text-fg-muted">
        <BranchIcon size={13} className="shrink-0" />
        Uncommitted changes on <BranchName name={currentBranchName} />
      </p>
    );
  }
  const isComparedWithBase = baseRef !== null && mergeBaseCommit !== null;
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs text-fg-muted">
      {note && (
        <span className="flex min-w-0 items-center gap-1.5 text-[#e3b341]" title={note}>
          <AlertIcon size={13} className="shrink-0" />
          <span className="truncate">{note}</span>
        </span>
      )}
      <span className="flex shrink-0 items-center gap-1.5">
        <BranchIcon size={13} className="shrink-0" />
        Comparing <BranchName name={currentBranchName} /> with
        <button
          type="button"
          onClick={onBaseChange}
          title="Change the base branch"
          className="flex items-center gap-1 rounded-md border border-border-default px-1.5 py-0.5 font-mono text-gray-100 hover:bg-gray-800"
        >
          {isComparedWithBase ? baseRef : "no base"}
          <ChevronDownIcon size={12} />
        </button>
        <span className="tabular-nums">
          · {isComparedWithBase ? `${commits.length} ${commits.length === 1 ? "commit" : "commits"} + uncommitted · ` : ""}
          {changedFileCount} {changedFileCount === 1 ? "file" : "files"}
        </span>
      </span>
    </div>
  );
}

function BranchName({ name }: { name: string }) {
  return <span className="max-w-72 truncate font-mono text-gray-200" title={name}>{name}</span>;
}
