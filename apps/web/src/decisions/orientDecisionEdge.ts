import type { DecisionEdge } from "@reviewdesk/shared";

// The map reads left to right in the order things had to happen: "A led_to B" puts A first, but "A depends_on B"
// puts B first, since A needs it. The arrow still points from A to B, so depends_on draws its arrowhead at the start.
export function orientDecisionEdge(decisionEdge: DecisionEdge) {
  const isReversed = decisionEdge.type === "depends_on";
  return {
    leftId: isReversed ? decisionEdge.to : decisionEdge.from,
    rightId: isReversed ? decisionEdge.from : decisionEdge.to,
    isArrowAtStart: isReversed,
  };
}
