import type { LonLat } from "@wayline/domain";
import type {
  MapLayerMouseEvent,
  MapLayerTouchEvent,
} from "react-map-gl/maplibre";

export type SpotAnchor =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

export type Spot = {
  at: LonLat;
  /** Opens a menu towards the middle of the map, so it stays in view. */
  anchor: SpotAnchor;
};

/** The spot of a click or touch on the map. */
export function spotOf(e: MapLayerMouseEvent | MapLayerTouchEvent): Spot {
  const { clientWidth, clientHeight } = e.target.getContainer();
  const v = e.point.y > clientHeight / 2 ? "bottom" : "top";
  const h = e.point.x > clientWidth / 2 ? "right" : "left";
  return { at: [e.lngLat.lng, e.lngLat.lat], anchor: `${v}-${h}` };
}
