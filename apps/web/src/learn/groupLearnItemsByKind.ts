import type { LearnItem } from "@reviewdesk/shared";
import type { LearnItemGroup } from "./types";

// Items arrive most important first, so a group's place follows its most important item.
export function groupLearnItemsByKind(learnItems: readonly LearnItem[]): LearnItemGroup[] {
  const learnItemGroups: LearnItemGroup[] = [];
  learnItems.forEach((learnItem) => {
    const learnItemGroup = learnItemGroups.find((existingGroup) => existingGroup.kind === learnItem.kind);
    if (learnItemGroup) {
      learnItemGroup.learnItems.push(learnItem);
    } else {
      learnItemGroups.push({ kind: learnItem.kind, learnItems: [learnItem] });
    }
  });
  return learnItemGroups;
}
