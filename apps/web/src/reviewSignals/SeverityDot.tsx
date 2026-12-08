import type { RedFlagSeverity } from "@reviewdesk/shared";
import { SEVERITY_COLORS, SEVERITY_LABELS } from "./constants";

export function SeverityDot({ severity, className = "" }: { severity: RedFlagSeverity; className?: string }) {
  return (
    <span
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: SEVERITY_COLORS[severity] }}
      title={SEVERITY_LABELS[severity]}
    />
  );
}
