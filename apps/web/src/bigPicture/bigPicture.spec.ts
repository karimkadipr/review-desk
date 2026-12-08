import { describe, expect, it } from "vitest";
import { groupByArea } from "./groupByArea";

describe("groupByArea", () => {
  it("groups items by area, in the order each area first appears", () => {
    const groups = groupByArea([
      { id: "a", area: "Storage" },
      { id: "b", area: "API" },
      { id: "c", area: "Storage" },
    ]);
    expect(groups.map(({ area, items }) => [area, items.map((item) => item.id)])).toEqual([
      ["Storage", ["a", "c"]],
      ["API", ["b"]],
    ]);
  });
});
