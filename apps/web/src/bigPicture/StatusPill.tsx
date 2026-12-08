import type { BranchChangeStatus } from "@reviewdesk/shared";
import { BRANCH_CHANGE_STATUS_STYLES } from "./constants";
import { StatusDot } from "./StatusDot";

export function StatusPill({ status }: { status: BranchChangeStatus }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs text-fg-muted">
      <StatusDot status={status} />
      {BRANCH_CHANGE_STATUS_STYLES[status].label}
    </span>
  );
}
