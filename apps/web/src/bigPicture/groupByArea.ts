// Keeps the order in which each area first appears, so Claude's most important group stays on top.
export function groupByArea<Item extends { area: string }>(items: readonly Item[]) {
  const itemsByArea = new Map<string, Item[]>();
  items.forEach((item) => {
    const areaItems = itemsByArea.get(item.area) ?? [];
    areaItems.push(item);
    itemsByArea.set(item.area, areaItems);
  });
  return [...itemsByArea].map(([area, areaItems]) => ({ area, items: areaItems }));
}
