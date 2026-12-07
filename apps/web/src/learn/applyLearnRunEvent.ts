import type { LearnRunEvent } from "@reviewdesk/shared";
import type { LearnRunState } from "./types";

// The previous briefing stays until the first batch of a re-run arrives; batch items are then
// added as they come, and "completed" replaces them with the merged list.
export function applyLearnRunEvent(learnRunState: LearnRunState, learnRunEvent: LearnRunEvent): LearnRunState {
  switch (learnRunEvent.type) {
    case "started":
      return { ...learnRunState, completedBatchCount: 0, batchCount: learnRunEvent.batchCount };
    case "batch-completed": {
      const earlierItems = learnRunEvent.completedBatchCount === 1 ? [] : learnRunState.learnItems;
      const earlierItemIds = new Set(earlierItems.map((learnItem) => learnItem.id));
      return {
        ...learnRunState,
        learnItems: [...earlierItems, ...learnRunEvent.learnItems.filter((learnItem) => !earlierItemIds.has(learnItem.id))],
        completedBatchCount: learnRunEvent.completedBatchCount,
        batchCount: learnRunEvent.batchCount,
      };
    }
    case "merging":
      return { ...learnRunState, isMerging: true };
    case "completed":
      return {
        ...learnRunState,
        status: "completed",
        isMerging: false,
        learnItems: learnRunEvent.learnRun.learnItems,
        completedLearnRun: learnRunEvent.learnRun,
      };
    case "failed":
      return { ...learnRunState, status: "failed", isMerging: false, errorMessage: learnRunEvent.message };
  }
}
