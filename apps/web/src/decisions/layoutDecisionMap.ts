import ELK from "elkjs/lib/elk.bundled.js";
import type { Decision, DecisionEdge } from "@reviewdesk/shared";
import { DECISION_NODE_HEIGHT, DECISION_NODE_WIDTH } from "./constants";
import { orientDecisionEdge } from "./orientDecisionEdge";
import { placeDecisionsInLanes } from "./placeDecisionsInLanes";

const elk = new ELK();

// elk layers the connected decisions left to right; its x positions become column numbers for the lanes.
async function findDecisionColumns(
  decisions: readonly Decision[],
  edges: readonly DecisionEdge[],
) {
  const connectedIds = new Set(edges.flatMap((edge) => [edge.from, edge.to]));
  const connectedDecisions = decisions.filter((decision) =>
    connectedIds.has(decision.id),
  );
  if (connectedDecisions.length === 0) return new Map<string, number>();

  const laidOutGraph = await elk.layout({
    id: "decisions",
    layoutOptions: { "elk.algorithm": "layered", "elk.direction": "RIGHT" },
    children: connectedDecisions.map((decision) => ({
      id: decision.id,
      width: DECISION_NODE_WIDTH,
      height: DECISION_NODE_HEIGHT,
    })),
    edges: edges.map((edge, edgeIndex) => {
      const { leftId, rightId } = orientDecisionEdge(edge);
      return { id: `edge-${edgeIndex}`, sources: [leftId], targets: [rightId] };
    }),
  });

  const roundedXById = new Map(
    (laidOutGraph.children ?? []).map((laidOutNode) => [
      laidOutNode.id,
      Math.round(laidOutNode.x ?? 0),
    ]),
  );
  const distinctXValues = [...new Set(roundedXById.values())].sort(
    (first, second) => first - second,
  );
  return new Map(
    [...roundedXById].map(([decisionId, x]) => [
      decisionId,
      distinctXValues.indexOf(x),
    ]),
  );
}

export async function layoutDecisionMap(
  decisions: readonly Decision[],
  edges: readonly DecisionEdge[],
  areas: readonly string[],
) {
  const decisionIds = new Set(decisions.map((decision) => decision.id));
  const visibleEdges = edges.filter(
    (edge) => decisionIds.has(edge.from) && decisionIds.has(edge.to),
  );
  return placeDecisionsInLanes(
    decisions,
    areas,
    await findDecisionColumns(decisions, visibleEdges),
  );
}
