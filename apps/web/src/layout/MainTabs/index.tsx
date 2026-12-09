import { useState, type ReactNode } from "react";
import { useSettings } from "../../api/useSettings";
import { GearIcon, PlayIcon } from "../../ui/icons";
import { ComparisonSummary } from "./ComparisonSummary";
import { findMainTabGroup, MAIN_TAB_BY_ID, MAIN_TAB_GROUPS } from "./constants";
import type { GroupRun, MainTabGroupId, MainTabId } from "./types";

type MainTabsProps = {
  selectedMainTabId: MainTabId;
  onMainTabSelect: (mainTabId: MainTabId) => void;
  // A small counter after a view's name, as GitHub shows next to "Files changed"; a tab shows its views' total.
  tabCounts: Partial<Record<MainTabId, number>>;
  sidebar: ReactNode;
  // Docked on the right of the view, beside its content rather than over it.
  sidePanel?: ReactNode;
  // The Claude runs behind each tab's views, started together by its "Run all" button.
  groupRuns?: Partial<Record<MainTabGroupId, readonly GroupRun[]>>;
  children: ReactNode;
};

// GitHub's pull request layout: the tabs run the full width, with the file list and the tab's content below them.
// Each tab groups the views that answer one question; a second row switches between them, and a tab reopens on the
// view last used in it.
export function MainTabs({ selectedMainTabId, onMainTabSelect, tabCounts, sidebar, sidePanel, groupRuns, children }: MainTabsProps) {
  const selectedGroup = findMainTabGroup(selectedMainTabId);
  const branchComparison = useSettings().settingsQuery.data?.branchComparison;
  const [lastViewIdByGroupId, setLastViewIdByGroupId] = useState<Partial<Record<MainTabGroupId, MainTabId>>>({});
  if (selectedGroup && lastViewIdByGroupId[selectedGroup.id] !== selectedMainTabId) {
    setLastViewIdByGroupId({ ...lastViewIdByGroupId, [selectedGroup.id]: selectedMainTabId });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav role="tablist" className="flex shrink-0 items-center gap-2 border-b border-border-muted px-4">
        {MAIN_TAB_GROUPS.map((mainTabGroup) => {
          const isSelected = mainTabGroup.id === selectedGroup?.id;
          const groupCount = sumCounts(mainTabGroup.viewIds.map((viewId) => tabCounts[viewId]));
          return (
            <button
              key={mainTabGroup.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              title={mainTabGroup.question}
              onClick={() => onMainTabSelect(lastViewIdByGroupId[mainTabGroup.id] ?? mainTabGroup.viewIds[0] ?? "overview")}
              className={`-mb-px flex items-center gap-2 border-b-2 py-2.5 ${
                isSelected ? "border-tab-underline font-semibold text-gray-100" : "border-transparent text-gray-300"
              }`}
            >
              <span className="rounded-md px-2 py-1 hover:bg-gray-800">
                {mainTabGroup.label}
                {groupCount !== undefined && <CountBadge count={groupCount} />}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          aria-pressed={selectedMainTabId === "settings"}
          onClick={() => onMainTabSelect("settings")}
          className={`ml-auto rounded-md p-1.5 hover:bg-gray-800 ${selectedMainTabId === "settings" ? "text-gray-100" : "text-fg-muted"}`}
        >
          <GearIcon size={16} />
        </button>
      </nav>
      {selectedGroup && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border-muted bg-canvas-subtle px-4 py-1.5">
          <nav aria-label={selectedGroup.question} className="flex min-h-7 items-center gap-1">
            <span className="mr-2 text-xs text-fg-muted">{selectedGroup.question}</span>
            {selectedGroup.viewIds.length > 1 &&
              selectedGroup.viewIds.map((viewId) => {
                const isSelected = viewId === selectedMainTabId;
                const viewCount = tabCounts[viewId];
                return (
                  <button
                    key={viewId}
                    type="button"
                    aria-current={isSelected ? "page" : undefined}
                    onClick={() => onMainTabSelect(viewId)}
                    className={`rounded-md px-2.5 py-1 text-sm ${
                      isSelected ? "bg-gray-800 font-medium text-gray-50" : "text-gray-300 hover:bg-gray-800/60 hover:text-gray-100"
                    }`}
                  >
                    {MAIN_TAB_BY_ID.get(viewId)?.label}
                    {viewCount !== undefined && <CountBadge count={viewCount} />}
                  </button>
                );
              })}
          </nav>
          {groupRuns?.[selectedGroup.id] && <RunAllButton groupRuns={groupRuns[selectedGroup.id] ?? []} />}
          {branchComparison && (
            <div className="ml-auto min-w-0">
              <ComparisonSummary
                branchComparison={branchComparison}
                isUncommittedOnly={selectedGroup.id === "files"}
              />
            </div>
          )}
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        {sidebar}
        {/* Keyed by view, so each view opens at its top rather than at the last view's scroll position. */}
        <section key={selectedMainTabId} role="tabpanel" className="min-h-0 min-w-0 flex-1 overflow-auto">
          {children}
        </section>
        {sidePanel}
      </div>
    </div>
  );
}

// Starts every Claude run behind the tab's views that isn't already going, in one click.
function RunAllButton({ groupRuns }: { groupRuns: readonly GroupRun[] }) {
  const startableRuns = groupRuns.filter((groupRun) => groupRun.canStart && !groupRun.isRunning);
  const runningCount = groupRuns.filter((groupRun) => groupRun.isRunning).length;
  if (groupRuns.length === 0) return null;
  return (
    <button
      type="button"
      disabled={startableRuns.length === 0}
      onClick={() => startableRuns.forEach((groupRun) => groupRun.start())}
      title={`Runs Claude for ${formatList(groupRuns.map((groupRun) => groupRun.label))}, side by side. Each is a Claude run; results that are already up to date come back from the cache.`}
      className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border-default px-2.5 text-xs font-medium text-gray-200 hover:bg-gray-800 disabled:opacity-50"
    >
      <PlayIcon size={12} />
      {runningCount > 0 && startableRuns.length === 0 ? `Running ${runningCount} of ${groupRuns.length}…` : groupRuns.length === 1 ? `Run ${groupRuns[0]?.label}` : `Run all ${groupRuns.length}`}
    </button>
  );
}

function formatList(labels: readonly string[]) {
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

function CountBadge({ count }: { count: number }) {
  return <span className="ml-2 rounded-full bg-neutral-muted px-1.5 py-px text-xs font-medium text-gray-100 tabular-nums">{count}</span>;
}

function sumCounts(counts: readonly (number | undefined)[]) {
  const definedCounts = counts.filter((count): count is number => count !== undefined);
  return definedCounts.length === 0 ? undefined : definedCounts.reduce((total, count) => total + count, 0);
}
