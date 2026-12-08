import type { DataFlow } from "@reviewdesk/shared";
import { LAYER_STYLES } from "./visualStyles";

// A flow at a glance: the layers it passes through, as quiet text, without repeating a layer twice in a row.
export function LayerPipeline({ flow }: { flow: DataFlow }) {
  const layers = flow.steps
    .map((flowStep) => flowStep.layer)
    .filter((layer, layerIndex, allLayers) => layer !== allLayers[layerIndex - 1]);
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-fg-muted">
      {layers.map((layer, layerIndex) => (
        <span key={`${layerIndex}:${layer}`} className="flex items-center gap-1.5">
          {layerIndex > 0 && <span className="text-gray-600">→</span>}
          {LAYER_STYLES[layer].label}
        </span>
      ))}
    </span>
  );
}
