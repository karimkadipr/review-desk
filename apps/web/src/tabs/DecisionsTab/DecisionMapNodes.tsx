import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { Decision } from "@reviewdesk/shared";
import {
  DECISION_NODE_HEIGHT,
  DECISION_NODE_WIDTH,
  DECISION_RISK_CLASS_NAMES,
  DECISION_SOURCE_BORDER_CLASS_NAMES,
} from "../../decisions/constants";

export type DecisionNodeData = {
  decision: Decision;
  isSelected: boolean;
  // Set while a sidebar file is selected: true for decisions that touched it, false for the rest.
  isFileHighlighted: boolean | undefined;
};

export type LaneNodeData = {
  area: string;
  width: number;
  height: number;
  isShaded: boolean;
};

export type DecisionMapNode =
  Node<DecisionNodeData, "decision"> | Node<LaneNodeData, "lane">;

// Only the title and the risk color are on the canvas; everything else opens on click.
export function DecisionNode({
  data,
}: NodeProps<Node<DecisionNodeData, "decision">>) {
  const { decision, isSelected, isFileHighlighted } = data;
  const highlightClassName =
    isFileHighlighted === true
      ? "ring-4 ring-blue-400"
      : isFileHighlighted === false
        ? "opacity-35"
        : "";
  return (
    <div
      style={{ width: DECISION_NODE_WIDTH, height: DECISION_NODE_HEIGHT }}
      className={`flex cursor-pointer items-center rounded-md border-2 px-3 text-sm leading-tight font-medium shadow-sm ${
        DECISION_RISK_CLASS_NAMES[decision.risk]
      } ${DECISION_SOURCE_BORDER_CLASS_NAMES[decision.source]} ${highlightClassName} ${isSelected ? "outline-2 outline-offset-2 outline-gray-100" : ""}`}
      title={`${decision.title}: ${decision.chosen}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!border-0 !bg-transparent"
        isConnectable={false}
      />
      <span className="line-clamp-2">{decision.title}</span>
      {!decision.isEvidenceVerified && (
        <span
          className="ml-auto shrink-0 pl-1 text-xs text-amber-400"
          title="Its evidence wasn't found in the sources"
        >
          ?
        </span>
      )}
      <Handle
        type="source"
        position={Position.Right}
        className="!border-0 !bg-transparent"
        isConnectable={false}
      />
    </div>
  );
}

export function LaneNode({ data }: NodeProps<Node<LaneNodeData, "lane">>) {
  return (
    <div
      style={{ width: data.width, height: data.height }}
      className={`pointer-events-none border-b border-gray-800 ${data.isShaded ? "bg-gray-950" : "bg-gray-900"}`}
    >
      <span className="block w-28 px-3 pt-3 text-xs font-semibold tracking-wide text-gray-400 uppercase">
        {data.area}
      </span>
    </div>
  );
}

export const DECISION_MAP_NODE_TYPES = {
  decision: DecisionNode,
  lane: LaneNode,
};
