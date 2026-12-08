import type { BranchChangeStatus } from "@reviewdesk/shared";
import { BRANCH_CHANGE_STATUS_STYLES } from "./constants";
import { StatusDot } from "./StatusDot";

const LEGEND_STATUSES: readonly BranchChangeStatus[] = ["new", "changed", "unchanged"];

export function StatusLegend() {
  return (
    <div className="flex items-center gap-3 text-xs text-fg-muted">
      {LEGEND_STATUSES.map((status) => (
        <span key={status} className="flex items-center gap-1.5">
          <StatusDot status={status} />
          {BRANCH_CHANGE_STATUS_STYLES[status].label}
        </span>
      ))}
    </div>
  );
}
