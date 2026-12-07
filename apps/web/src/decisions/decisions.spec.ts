import { describe, expect, it } from "vitest";
import type { Decision } from "@reviewdesk/shared";
import {
  DECISION_COLUMN_GAP,
  DECISION_NODE_WIDTH,
  LANE_LABEL_WIDTH,
  MINIMUM_LOOSE_DECISION_COLUMNS,
} from "./constants";
import {
  EMPTY_DECISION_FILTERS,
  filterDecisions,
  listDecisionAreas,
  sortDecisionsByTime,
} from "./filterDecisions";
import { layoutDecisionMap } from "./layoutDecisionMap";
import { placeDecisionsInLanes } from "./placeDecisionsInLanes";

function createDecision(
  id: string,
  overrides: Partial<Decision> = {},
): Decision {
  return {
    id,
    title: id,
    question: "",
    chosen: "x",
    alternatives: [],
    reason: "",
    files: [],
    area: "API",
    risk: "low",
    source: "inferred",
    evidence: "",
    timestamp: null,
    isEvidenceVerified: true,
    ...overrides,
  };
}

const columnX = (column: number) =>
  LANE_LABEL_WIDTH + column * (DECISION_NODE_WIDTH + DECISION_COLUMN_GAP);

describe("placeDecisionsInLanes", () => {
  it("stacks lanes by area, keeps connected decisions in their column and wraps loose ones into rows", () => {
    const decisions = [
      createDecision("a", { area: "Data" }),
      createDecision("b", { area: "API" }),
      ...Array.from(
        { length: MINIMUM_LOOSE_DECISION_COLUMNS + 1 },
        (_, looseIndex) =>
          createDecision(`loose-${looseIndex}`, { area: "Data" }),
      ),
    ];
    const layout = placeDecisionsInLanes(
      decisions,
      ["Data", "API"],
      new Map([
        ["a", 0],
        ["b", 1],
      ]),
    );

    const positionById = new Map(
      layout.positionedDecisions.map((positioned) => [
        positioned.decisionId,
        positioned,
      ]),
    );
    expect(layout.positionedLanes.map((lane) => lane.area)).toEqual([
      "Data",
      "API",
    ]);
    const [dataLane, apiLane] = layout.positionedLanes;
    expect(apiLane?.y).toBe((dataLane?.y ?? 0) + (dataLane?.height ?? 0));
    expect(positionById.get("a")?.x).toBe(columnX(0));
    expect(positionById.get("b")?.x).toBe(columnX(1));
    // "a" takes row 0 column 0, so the loose decisions fill the rest of row 0, then wrap to row 1.
    expect(positionById.get("loose-0")?.x).toBe(columnX(1));
    expect(positionById.get("loose-0")?.y).toBe(positionById.get("a")?.y);
    expect(
      positionById.get(`loose-${MINIMUM_LOOSE_DECISION_COLUMNS - 1}`)?.y,
    ).toBeGreaterThan(positionById.get("a")?.y ?? 0);
    expect(layout.width).toBe(columnX(MINIMUM_LOOSE_DECISION_COLUMNS));
  });
});

describe("layoutDecisionMap", () => {
  it("puts a decision right of the one that led to it, and left of the one that depends on it, even across lanes", async () => {
    const decisions = [
      createDecision("first", { area: "Data" }),
      createDecision("second", { area: "API" }),
      createDecision("third", { area: "Data" }),
    ];
    const layout = await layoutDecisionMap(
      decisions,
      [
        { from: "first", to: "second", type: "led_to" },
        { from: "third", to: "second", type: "depends_on" },
        { from: "first", to: "missing", type: "led_to" },
      ],
      listDecisionAreas(decisions),
    );
    const xById = new Map(
      layout.positionedDecisions.map((positioned) => [
        positioned.decisionId,
        positioned.x,
      ]),
    );
    expect(xById.get("first")).toBeLessThan(xById.get("second") ?? 0);
    expect(xById.get("second")).toBeLessThan(xById.get("third") ?? 0);
  });
});

describe("decision filters and timeline order", () => {
  const decisions = [
    createDecision("late", {
      risk: "high",
      source: "log",
      area: "Data",
      timestamp: "2026-12-07T12:00:00Z",
    }),
    createDecision("undated", { risk: "low" }),
    createDecision("early", {
      risk: "medium",
      source: "transcript",
      timestamp: "2026-12-07T09:00:00Z",
    }),
  ];

  it("filters by every set that is not empty", () => {
    expect(filterDecisions(decisions, EMPTY_DECISION_FILTERS)).toHaveLength(3);
    expect(
      filterDecisions(decisions, {
        ...EMPTY_DECISION_FILTERS,
        risks: new Set(["high", "medium"]),
        sources: new Set(["transcript"]),
      }).map((decision) => decision.id),
    ).toEqual(["early"]);
  });

  it("orders dated decisions by time and keeps undated ones apart", () => {
    const { datedDecisions, undatedDecisions } = sortDecisionsByTime(decisions);
    expect(datedDecisions.map((decision) => decision.id)).toEqual([
      "early",
      "late",
    ]);
    expect(undatedDecisions.map((decision) => decision.id)).toEqual([
      "undated",
    ]);
  });

  it("lists areas by size, then by name", () => {
    expect(listDecisionAreas(decisions)).toEqual(["API", "Data"]);
  });
});
