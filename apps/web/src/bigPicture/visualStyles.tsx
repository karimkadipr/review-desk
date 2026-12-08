import type { ComponentType } from "react";
import type { BranchChangeStatus, FeaturePartKind, FlowStepLayer, ProducedArtifactKind } from "@reviewdesk/shared";
import {
  BracesIcon,
  ClockIcon,
  CodeIcon,
  CubeIcon,
  DatabaseIcon,
  GearIcon,
  GlobeIcon,
  MonitorIcon,
  PlugIcon,
  SearchIcon,
  ServerIcon,
  StackIcon,
  TableIcon,
} from "../ui/icons";

type IconComponent = ComponentType<{ size?: number; className?: string }>;

type LayerStyle = { label: string; color: string; Icon: IconComponent };

// Each layer's name and icon. The colour is kept for the few places that still mark a layer; diagrams stay neutral so
// colour is left for what the branch did (new, changed) and for risk.
export const LAYER_STYLES: Record<FlowStepLayer, LayerStyle> = {
  client: { label: "Client", color: "#4493f8", Icon: MonitorIcon },
  api: { label: "API", color: "#ab7df8", Icon: PlugIcon },
  server: { label: "Server", color: "#3fb950", Icon: ServerIcon },
  queue: { label: "Queue", color: "#db61a2", Icon: StackIcon },
  database: { label: "Database", color: "#f0883e", Icon: DatabaseIcon },
  external: { label: "External", color: "#d29922", Icon: GlobeIcon },
  other: { label: "Other", color: "#9198a1", Icon: CubeIcon },
};

// Lanes run left to right in the order a request usually travels.
export const LAYER_ORDER: readonly FlowStepLayer[] = ["client", "api", "server", "queue", "database", "external", "other"];

export const FEATURE_PART_KIND_ICONS: Record<FeaturePartKind, IconComponent> = {
  table: TableIcon,
  query: SearchIcon,
  endpoint: PlugIcon,
  page: MonitorIcon,
  component: CubeIcon,
  service: ServerIcon,
  job: ClockIcon,
  config: GearIcon,
  other: CodeIcon,
};

export const PRODUCED_ARTIFACT_KIND_STYLES: Record<ProducedArtifactKind, { label: string; Icon: IconComponent; color: string }> = {
  table: { label: "Table", Icon: TableIcon, color: "#f0883e" },
  migration: { label: "Migration", Icon: StackIcon, color: "#f0883e" },
  query: { label: "Query", Icon: SearchIcon, color: "#f0883e" },
  endpoint: { label: "Endpoint", Icon: PlugIcon, color: "#ab7df8" },
  function: { label: "Function", Icon: CodeIcon, color: "#3fb950" },
  component: { label: "Component", Icon: CubeIcon, color: "#4493f8" },
  type: { label: "Type", Icon: BracesIcon, color: "#9198a1" },
  config: { label: "Config", Icon: GearIcon, color: "#9198a1" },
  job: { label: "Job", Icon: ClockIcon, color: "#db61a2" },
  other: { label: "Other", Icon: CodeIcon, color: "#9198a1" },
};

// The feature map's columns: the parts of a feature sorted from what the user sees to where data is kept.
export const FEATURE_MAP_COLUMNS: readonly { title: string; layer: FlowStepLayer; kinds: readonly FeaturePartKind[] }[] = [
  { title: "Screens", layer: "client", kinds: ["page", "component"] },
  { title: "API", layer: "api", kinds: ["endpoint"] },
  { title: "Logic", layer: "server", kinds: ["service", "job", "query"] },
  { title: "Data", layer: "database", kinds: ["table"] },
  { title: "Other", layer: "other", kinds: ["config", "other"] },
];

// How a box looks by what the branch did to it: new and changed get a quiet coloured edge, existing code recedes.
export const STATUS_BOX_STYLES: Record<BranchChangeStatus, { className: string; color: string }> = {
  new: { className: "border-success-fg/40", color: "#3fb950" },
  changed: { className: "border-attention-fg/40", color: "#d29922" },
  unchanged: { className: "border-dashed border-border-default text-fg-muted", color: "#656c76" },
};

// A colour with an alpha, for washes in the layer's own colour.
export function withAlpha(hexColor: string, alpha: number) {
  return `${hexColor}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0")}`;
}
