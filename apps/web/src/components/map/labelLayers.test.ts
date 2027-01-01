import type { LayerSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";
import { raiseLabels } from "./labelLayers";

const base = (type: "line" | "symbol", id: string) =>
  ({
    id,
    type,
    source: "openmaptiles",
    "source-layer": "any",
  }) as LayerSpecification;

const own = (id: string) =>
  ({ id, type: "line", source: id }) as LayerSpecification;

function fakeMap(layers: LayerSpecification[]) {
  let moves = 0;
  return {
    ids: () => layers.map((layer) => layer.id),
    moves: () => moves,
    getStyle: () => ({ layers: [...layers] }),
    moveLayer(id: string, beforeId?: string) {
      moves++;
      const moved = layers.filter((layer) => layer.id === id);
      layers = layers.filter((layer) => layer.id !== id);
      const at = layers.findIndex((layer) => layer.id === beforeId);
      layers.splice(at < 0 ? layers.length : at, 0, ...moved);
    },
  };
}

describe("raiseLabels", () => {
  it("moves labels between roads above them", () => {
    const map = fakeMap([
      base("symbol", "water_name"),
      base("line", "road"),
      base("symbol", "road_name"),
      base("line", "boundary"),
      base("symbol", "place"),
    ]);
    expect(raiseLabels(map)).toBe("water_name");
    expect(map.ids()).toEqual([
      "road",
      "boundary",
      "water_name",
      "road_name",
      "place",
    ]);
  });

  it("moves nothing the second time", () => {
    const map = fakeMap([
      base("symbol", "water_name"),
      base("line", "road"),
      base("symbol", "place"),
    ]);
    raiseLabels(map);
    const moves = map.moves();
    expect(raiseLabels(map)).toBe("water_name");
    expect(map.moves()).toBe(moves);
  });

  it("ignores our own layers", () => {
    const map = fakeMap([
      base("line", "road"),
      own("route"),
      base("symbol", "place"),
      own("route-hit"),
    ]);
    expect(raiseLabels(map)).toBe("place");
    expect(map.moves()).toBe(0);
  });

  it("finds no label in an empty style", () => {
    expect(raiseLabels(fakeMap([]))).toBeUndefined();
  });
});
