import type { LayerSpecification } from "maplibre-gl";

/** Vector source of both base styles. Our own layers use other sources. */
const BASE_SOURCE = "openmaptiles";

type LayerMap = {
  getStyle: () => { layers?: LayerSpecification[] } | undefined;
  moveLayer: (id: string, beforeId?: string) => unknown;
};

/**
 * Moves the base map labels above all its lines and areas. Returns the
 * lowest label: our layers go below it, so no road covers a route.
 * The dark style has water, road names and arrows between its roads.
 */
export function raiseLabels(map: LayerMap): string | undefined {
  const base = (map.getStyle()?.layers ?? []).filter(
    (layer) => "source" in layer && layer.source === BASE_SOURCE,
  );
  const lastShape = base.findLastIndex((layer) => layer.type !== "symbol");
  const above = base[lastShape + 1]?.id;
  const buried = base
    .slice(0, lastShape + 1)
    .filter((layer) => layer.type === "symbol");
  for (const layer of buried) map.moveLayer(layer.id, above);
  return buried[0]?.id ?? above;
}
