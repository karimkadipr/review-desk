export type MainTabId =
  | "overview"
  | "redFlags"
  | "decisions"
  | "flows"
  | "impact"
  | "session"
  | "triage"
  | "diff"
  | "learn"
  | "settings";

export type MainTab = {
  id: MainTabId;
  label: string;
};

export type MainTabGroupId = "overview" | "understand" | "risks" | "files";

// A tab in the top bar: the question it answers, and the views that answer it, shown as a second row when there are
// several.
export type MainTabGroup = {
  id: MainTabGroupId;
  label: string;
  question: string;
  viewIds: readonly MainTabId[];
};
