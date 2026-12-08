import type { BranchChangeStatus } from "@reviewdesk/shared";
import { STATUS_BOX_STYLES } from "./visualStyles";

// What the branch did to a part, as a dot: the only colour a part or step carries.
export function StatusDot({ status }: { status: BranchChangeStatus }) {
  return (
    <span
      className={`h-1.5 w-1.5 shrink-0 rounded-full ${status === "unchanged" ? "border border-gray-500" : ""}`}
      style={status === "unchanged" ? undefined : { backgroundColor: STATUS_BOX_STYLES[status].color }}
    />
  );
}
