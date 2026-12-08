import type { ChangeKind } from "@reviewdesk/shared";

type ChangeKindBadge = {
  letter: string;
  label: string;
  className: string;
};

export const CHANGE_KIND_BADGES: Record<ChangeKind, ChangeKindBadge> = {
  modified: { letter: "M", label: "Modified", className: "text-amber-400" },
  added: { letter: "A", label: "Added", className: "text-green-400" },
  untracked: { letter: "?", label: "Untracked (new, not staged)", className: "text-green-400" },
  deleted: { letter: "D", label: "Deleted", className: "text-red-400" },
  renamed: { letter: "R", label: "Renamed", className: "text-blue-400" },
  "type-changed": { letter: "T", label: "Type changed", className: "text-purple-400" },
  unmerged: { letter: "U", label: "Unmerged (conflict)", className: "text-red-400" },
};

// Each level of the file tree steps in by this much, as in GitHub's file tree.
export const SIDEBAR_INDENT_PIXELS = 12;
