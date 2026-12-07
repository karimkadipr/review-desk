import type { Decision } from "@reviewdesk/shared";
import {
  DECISION_COLUMN_GAP,
  DECISION_NODE_HEIGHT,
  DECISION_NODE_WIDTH,
  DECISION_ROW_GAP,
  LANE_LABEL_WIDTH,
  LANE_PADDING,
  MINIMUM_LOOSE_DECISION_COLUMNS,
} from "./constants";
import type {
  DecisionMapLayout,
  PositionedDecision,
  PositionedLane,
} from "./types";

// Columns come from elk's left-to-right layering of connected decisions, so every edge points rightward across
// lanes. Each area is a horizontal lane: a connected decision sits in its column at the first free row, and
// unconnected decisions fill the remaining cells row by row.
export function placeDecisionsInLanes(
  decisions: readonly Decision[],
  areas: readonly string[],
  columnByDecisionId: ReadonlyMap<string, number>,
): DecisionMapLayout {
  const layeredColumnCount =
    Math.max(0, ...columnByDecisionId.values()) +
    (columnByDecisionId.size > 0 ? 1 : 0);
  const looseColumnCount = Math.max(
    layeredColumnCount,
    MINIMUM_LOOSE_DECISION_COLUMNS,
  );
  const positionedDecisions: PositionedDecision[] = [];
  const positionedLanes: PositionedLane[] = [];
  let usedColumnCount = 0;
  let laneTop = 0;

  areas.forEach((area) => {
    const laneDecisions = decisions.filter(
      (decision) => decision.area === area,
    );
    if (laneDecisions.length === 0) return;
    const occupiedCells = new Set<string>();
    const cellByDecisionId = new Map<string, { row: number; column: number }>();

    function claimCell(decisionId: string, row: number, column: number) {
      occupiedCells.add(`${row},${column}`);
      cellByDecisionId.set(decisionId, { row, column });
      usedColumnCount = Math.max(usedColumnCount, column + 1);
    }

    laneDecisions
      .filter((decision) => columnByDecisionId.has(decision.id))
      .forEach((decision) => {
        const column = columnByDecisionId.get(decision.id) ?? 0;
        let row = 0;
        while (occupiedCells.has(`${row},${column}`)) row += 1;
        claimCell(decision.id, row, column);
      });

    let looseCellIndex = 0;
    laneDecisions
      .filter((decision) => !columnByDecisionId.has(decision.id))
      .forEach((decision) => {
        while (
          occupiedCells.has(
            `${Math.floor(looseCellIndex / looseColumnCount)},${looseCellIndex % looseColumnCount}`,
          )
        ) {
          looseCellIndex += 1;
        }
        claimCell(
          decision.id,
          Math.floor(looseCellIndex / looseColumnCount),
          looseCellIndex % looseColumnCount,
        );
      });

    const rowCount =
      Math.max(...[...cellByDecisionId.values()].map((cell) => cell.row)) + 1;
    cellByDecisionId.forEach((cell, decisionId) => {
      positionedDecisions.push({
        decisionId,
        x:
          LANE_LABEL_WIDTH +
          cell.column * (DECISION_NODE_WIDTH + DECISION_COLUMN_GAP),
        y:
          laneTop +
          LANE_PADDING +
          cell.row * (DECISION_NODE_HEIGHT + DECISION_ROW_GAP),
      });
    });
    const laneHeight =
      LANE_PADDING * 2 +
      rowCount * DECISION_NODE_HEIGHT +
      (rowCount - 1) * DECISION_ROW_GAP;
    positionedLanes.push({ area, y: laneTop, height: laneHeight });
    laneTop += laneHeight;
  });

  return {
    positionedDecisions,
    positionedLanes,
    width:
      LANE_LABEL_WIDTH +
      usedColumnCount * (DECISION_NODE_WIDTH + DECISION_COLUMN_GAP),
  };
}
