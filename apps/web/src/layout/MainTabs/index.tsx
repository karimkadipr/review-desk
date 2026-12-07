import type { ReactNode } from "react";
import { VISIBLE_MAIN_TABS } from "./constants";
import type { MainTabId } from "./types";

type MainTabsProps = {
  selectedMainTabId: MainTabId | undefined;
  onMainTabSelect: (mainTabId: MainTabId) => void;
  children: ReactNode;
};

export function MainTabs({ selectedMainTabId, onMainTabSelect, children }: MainTabsProps) {
  if (VISIBLE_MAIN_TABS.length === 0) {
    return <p className="p-6 text-gray-400">All tabs are hidden.</p>;
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div role="tablist" className="flex shrink-0 gap-1 border-b border-gray-800 px-2">
        {VISIBLE_MAIN_TABS.map((mainTab) => {
          const isSelected = mainTab.id === selectedMainTabId;
          return (
            <button
              key={mainTab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onMainTabSelect(mainTab.id)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
                isSelected
                  ? "border-gray-100 text-gray-100"
                  : "border-transparent text-gray-400 hover:text-gray-200"
              }`}
            >
              {mainTab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-auto">
        {children}
      </div>
    </section>
  );
}
