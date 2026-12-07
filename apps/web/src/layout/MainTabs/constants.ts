import type { MainTab, MainTabId } from "./types";

export const MAIN_TABS: readonly MainTab[] = [
  { id: "triage", label: "Triage" },
  { id: "learn", label: "Learn" },
  { id: "decisions", label: "Decisions" },
  { id: "diff", label: "Diff" },
];

// Tabs listed here are not rendered. Remove an id once its milestone ships.
export const HIDDEN_MAIN_TAB_IDS: readonly MainTabId[] = [];

export const VISIBLE_MAIN_TABS = MAIN_TABS.filter((mainTab) => !HIDDEN_MAIN_TAB_IDS.includes(mainTab.id));
