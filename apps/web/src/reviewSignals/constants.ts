import type { ClaimVerdict, ImpactHandling, ImpactKind, RedFlagKind, RedFlagSeverity } from "@reviewdesk/shared";

// The same three colours as decision risk: red, amber, grey.
export const SEVERITY_COLORS: Record<RedFlagSeverity, string> = {
  high: "#f85149",
  medium: "#d29922",
  low: "#656c76",
};

export const SEVERITY_LABELS: Record<RedFlagSeverity, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const SEVERITY_ORDER: readonly RedFlagSeverity[] = ["high", "medium", "low"];

// What each kind of flag is, and why it matters, in a line.
export const RED_FLAG_KIND_TEXT: Record<RedFlagKind, { title: string; explanation: string }> = {
  "test-skipped": {
    title: "Tests turned off",
    explanation: "A skipped test always passes. Check it isn't hiding a failure the change caused.",
  },
  "test-deleted": {
    title: "Test files deleted",
    explanation: "Whatever they checked is no longer checked.",
  },
  "assertions-removed": {
    title: "Tests that check less",
    explanation: "Fewer assertions than before: a test can be loosened until it passes.",
  },
  "check-removed": {
    title: "Checks removed",
    explanation: "An auth, permission or validation call is gone and doesn't come back elsewhere in the file.",
  },
  "error-swallowed": {
    title: "Errors ignored",
    explanation: "An empty catch hides the failure: the code carries on as if it worked.",
  },
  "type-check-bypassed": {
    title: "Type checks bypassed",
    explanation: "any, @ts-ignore or a disabled lint rule: the compiler no longer checks this.",
  },
  unfinished: {
    title: "Unfinished work",
    explanation: "TODOs and stubs: something was left for later.",
  },
  "placeholder-data": {
    title: "Placeholder data",
    explanation: "Sample, dummy or hardcoded values outside tests.",
  },
  "debug-left": {
    title: "Debug code left in",
    explanation: "console.log and breakpoints that shouldn't ship.",
  },
  "dependency-added": {
    title: "New dependencies",
    explanation: "Packages the project didn't use before.",
  },
};

export const CLAIM_VERDICT_TEXT: Record<ClaimVerdict, { label: string; className: string }> = {
  missing: { label: "Not in the diff", className: "text-[#ff7b72]" },
  partial: { label: "Partly done", className: "text-[#e3b341]" },
  done: { label: "Done", className: "text-success-fg" },
};

export const IMPACT_KIND_LABELS: Record<ImpactKind, string> = {
  api: "API",
  schema: "Database",
  function: "Function",
  type: "Type",
  config: "Config",
  behavior: "Behaviour",
  dependency: "Dependency",
  other: "Other",
};

export const IMPACT_HANDLING_TEXT: Record<ImpactHandling, { label: string; className: string }> = {
  "not-updated": { label: "Not updated", className: "text-[#ff7b72]" },
  unclear: { label: "Unclear", className: "text-[#e3b341]" },
  updated: { label: "Updated", className: "text-success-fg" },
};
