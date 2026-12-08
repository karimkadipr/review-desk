import type { MainTab, MainTabGroup, MainTabGroupId, MainTabId } from "./types";

export const MAIN_TABS: readonly MainTab[] = [
  { id: "overview", label: "Overview" },
  { id: "decisions", label: "Decisions" },
  { id: "flows", label: "Data flow" },
  { id: "redFlags", label: "Red flags" },
  { id: "impact", label: "Impact" },
  { id: "session", label: "How it went" },
  { id: "triage", label: "Triage" },
  { id: "diff", label: "Diff" },
  { id: "learn", label: "Learn" },
  { id: "settings", label: "Settings" },
];

// The top bar, one tab per question a reviewer asks, in the order they ask them. Settings is a gear on the right.
export const MAIN_TAB_GROUPS: readonly MainTabGroup[] = [
  { id: "overview", label: "Overview", question: "What this branch does", viewIds: ["overview"] },
  { id: "understand", label: "Understand", question: "What was built, and why", viewIds: ["decisions", "flows"] },
  { id: "risks", label: "Risks", question: "What could go wrong", viewIds: ["redFlags", "impact", "session"] },
  { id: "files", label: "Files", question: "Review it line by line", viewIds: ["triage", "diff", "learn"] },
];

export const MAIN_TAB_BY_ID = new Map(MAIN_TABS.map((mainTab) => [mainTab.id, mainTab]));

export function findMainTabGroup(mainTabId: MainTabId): MainTabGroup | undefined {
  return MAIN_TAB_GROUPS.find((mainTabGroup) => mainTabGroup.viewIds.includes(mainTabId));
}

export const DEFAULT_MAIN_TAB_ID: MainTabId = "overview";

export const MAIN_TAB_GROUP_IDS: readonly MainTabGroupId[] = MAIN_TAB_GROUPS.map((mainTabGroup) => mainTabGroup.id);

// These explain the whole branch, not the uncommitted files the sidebar lists, so the sidebar is hidden on them.
export const MAIN_TAB_IDS_WITHOUT_SIDEBAR: readonly MainTabId[] = [
  "overview",
  "redFlags",
  "decisions",
  "flows",
  "impact",
  "session",
  "settings",
];
