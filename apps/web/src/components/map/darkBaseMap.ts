import type { ThemeTokens } from "@wayline/ui";
import type { Map as MaplibreMap } from "maplibre-gl";

type PaintName = Parameters<MaplibreMap["setPaintProperty"]>[1];

/**
 * Lifts the dark base style, which is almost black with hardly readable
 * place names. Safe to call on every style event: setting the same value
 * again does nothing.
 */
export function liftDarkBaseMap(map: MaplibreMap, tokens: ThemeTokens) {
  for (const layer of map.getStyle().layers) {
    // Own layers come without a vector tile source layer.
    const source = "source-layer" in layer ? layer["source-layer"] : undefined;
    if (!source && layer.id !== "background") continue;
    const paint = (name: PaintName, value: string | number) =>
      map.setPaintProperty(layer.id, name, value);

    if (layer.type === "background") {
      paint("background-color", tokens.surfaceRaised);
    } else if (layer.type === "symbol") {
      const big = /city|state|country/.test(layer.id);
      paint("text-color", big ? tokens.text : tokens.textMuted);
      paint("text-halo-color", tokens.bg);
    } else if (source === "water") {
      paint("fill-color", tokens.bg);
    } else if (source === "waterway") {
      paint("line-color", tokens.bg);
    } else if (layer.id === "landuse_park") {
      paint("fill-color", tokens.surfaceRaised);
    } else if (layer.id === "landuse_residential") {
      paint("fill-color", tokens.border);
      paint("fill-opacity", 0.6);
    } else if (layer.id === "aeroway-area") {
      paint("fill-color", tokens.border);
    } else if (layer.type === "line") {
      if (source === "boundary" || layer.id.includes("casing")) {
        paint("line-color", tokens.routeDimmed);
      } else if (layer.id.includes("inner")) {
        paint("line-color", tokens.border);
      } else if (/highway_(path|minor|.*subtle)/.test(layer.id)) {
        paint("line-color", tokens.routeDimmed);
        paint("line-opacity", 0.6);
      }
    }
  }
}
