import { useEffect, useState } from "react";
import {
  Controls,
  MarkerType,
  Panel,
  ReactFlow,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Decision, DecisionEdge } from "@reviewdesk/shared";
import {
  DECISION_COLUMN_GAP,
  DECISION_EDGE_STYLES,
  DECISION_EDGE_TYPE_LABELS,
  DECISION_SOURCE_BORDER_CLASS_NAMES,
  DECISION_SOURCE_SHORT_LABELS,
  DECISION_SOURCES,
} from "../../decisions/constants";
import { layoutDecisionMap } from "../../decisions/layoutDecisionMap";
import { orientDecisionEdge } from "../../decisions/orientDecisionEdge";
import type { DecisionMapLayout } from "../../decisions/types";
import {
  DECISION_MAP_NODE_TYPES,
  type DecisionMapNode,
} from "./DecisionMapNodes";

type DecisionMapProps = {
  decisions: readonly Decision[];
  edges: readonly DecisionEdge[];
  areas: readonly string[];
  selectedDecisionId: string | undefined;
  highlightedDecisionIds: ReadonlySet<string> | undefined;
  onDecisionSelect: (decisionId: string) => void;
};

export function DecisionMap({
  decisions,
  edges,
  areas,
  selectedDecisionId,
  highlightedDecisionIds,
  onDecisionSelect,
}: DecisionMapProps) {
  const [decisionMapLayout, setDecisionMapLayout] =
    useState<DecisionMapLayout>();
  const [layoutError, setLayoutError] = useState<string>();
  // Remounting React Flow when the set of decisions changes makes it fit the new map into view.
  const layoutKey = decisions.map((decision) => decision.id).join("|");

  useEffect(() => {
    let isCurrent = true;
    layoutDecisionMap(decisions, edges, areas).then(
      (newLayout) => isCurrent && setDecisionMapLayout(newLayout),
      (error: unknown) =>
        isCurrent &&
        setLayoutError(error instanceof Error ? error.message : String(error)),
    );
    return () => {
      isCurrent = false;
    };
  }, [decisions, edges, areas]);

  if (layoutError)
    return (
      <p className="p-4 text-sm text-red-400">
        Couldn't lay out the map: {layoutError}
      </p>
    );
  if (!decisionMapLayout)
    return <p className="p-4 text-sm text-gray-400">Laying out the map…</p>;

  const decisionById = new Map(
    decisions.map((decision) => [decision.id, decision]),
  );
  const laneWidth = decisionMapLayout.width + DECISION_COLUMN_GAP;
  const mapNodes: DecisionMapNode[] = [
    ...decisionMapLayout.positionedLanes.map((positionedLane, laneIndex) => ({
      id: `lane:${positionedLane.area}`,
      type: "lane" as const,
      position: { x: 0, y: positionedLane.y },
      data: {
        area: positionedLane.area,
        width: laneWidth,
        height: positionedLane.height,
        isShaded: laneIndex % 2 === 1,
      },
      selectable: false,
      draggable: false,
      focusable: false,
      zIndex: -1,
    })),
    ...decisionMapLayout.positionedDecisions.flatMap((positionedDecision) => {
      const decision = decisionById.get(positionedDecision.decisionId);
      if (!decision) return [];
      return [
        {
          id: decision.id,
          type: "decision" as const,
          position: { x: positionedDecision.x, y: positionedDecision.y },
          data: {
            decision,
            isSelected: decision.id === selectedDecisionId,
            isFileHighlighted: highlightedDecisionIds
              ? highlightedDecisionIds.has(decision.id)
              : undefined,
          },
          draggable: false,
        },
      ];
    }),
  ];
  const mapEdges: Edge[] = edges
    .filter(
      (decisionEdge) =>
        decisionById.has(decisionEdge.from) &&
        decisionById.has(decisionEdge.to),
    )
    .map((decisionEdge) => {
      const { leftId, rightId, isArrowAtStart } =
        orientDecisionEdge(decisionEdge);
      const arrowMarker = {
        type: MarkerType.ArrowClosed,
        color: DECISION_EDGE_STYLES[decisionEdge.type].stroke,
      };
      return {
        id: `${decisionEdge.from}->${decisionEdge.to}:${decisionEdge.type}`,
        source: leftId,
        target: rightId,
        style: { ...DECISION_EDGE_STYLES[decisionEdge.type], strokeWidth: 1.5 },
        ...(isArrowAtStart
          ? { markerStart: arrowMarker }
          : { markerEnd: arrowMarker }),
        ariaLabel: `${decisionById.get(decisionEdge.from)?.title} ${DECISION_EDGE_TYPE_LABELS[decisionEdge.type]} ${decisionById.get(decisionEdge.to)?.title}`,
        focusable: false,
      };
    });

  // The app is dark-only; forceColorMode keeps React Flow dark even when the system prefers light.
  return (
    <ReactFlow
      key={layoutKey}
      nodes={mapNodes}
      edges={mapEdges}
      nodeTypes={DECISION_MAP_NODE_TYPES}
      onNodeClick={(_clickEvent, clickedNode) => {
        if (clickedNode.type === "decision") onDecisionSelect(clickedNode.id);
      }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      fitView
      fitViewOptions={{ padding: 0.1, maxZoom: 1 }}
      minZoom={0.2}
      proOptions={{ hideAttribution: true }}
      forceColorMode="dark"
      className="dark bg-gray-950"
    >
      <Controls showInteractive={false} />
      <Panel position="top-right">
        <DecisionMapLegend />
      </Panel>
    </ReactFlow>
  );
}

function DecisionMapLegend() {
  return (
    <div className="space-y-1 rounded border border-gray-800 bg-gray-900/90 px-3 py-2 text-xs text-gray-400 shadow-sm">
      <p className="flex items-center gap-3">
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm border border-red-500 bg-red-950/60" />
          high
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm border border-amber-500 bg-amber-950/60" />
          medium
        </span>
        <span className="flex items-center gap-1">
          <span className="h-3 w-3 rounded-sm border border-gray-500 bg-gray-800" />
          low risk
        </span>
      </p>
      <p className="flex items-center gap-3">
        {DECISION_SOURCES.map((decisionSource) => (
          <span key={decisionSource} className="flex items-center gap-1">
            <span
              className={`h-3 w-4 rounded-sm border-2 border-gray-400 ${DECISION_SOURCE_BORDER_CLASS_NAMES[decisionSource]}`}
            />
            {DECISION_SOURCE_SHORT_LABELS[decisionSource]}
          </span>
        ))}
      </p>
      <p className="flex items-center gap-3">
        <span>→ led to</span>
        <span title="The arrow points at what the decision needs">
          ⇠ depends on
        </span>
        <span className="text-red-400">⇢ conflicts with</span>
      </p>
    </div>
  );
}
