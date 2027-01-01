import type { MapLayerKind } from "@wayline/ui";
import { useState } from "react";

/** View of the panel under the trip map. Weather adds the weather map. */
export type PanelView = "elevation" | "weather";

export type MapLayers = Record<MapLayerKind, boolean>;

const allOn: MapLayers = {
  network: true,
  hotels: true,
  towns: true,
  stations: true,
  rain: true,
  wind: true,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode: the choice stays for this page only.
  }
}

/** A choice that is kept per browser. */
function useStored<T>(key: string, fallback: T): [T, (next: T) => void] {
  const [value, setValue] = useState(() => read(key, fallback));
  return [
    value,
    (next) => {
      setValue(next);
      write(key, next);
    },
  ];
}

/** Kept apart for day trips ahead, which open on the weather. */
export function usePanelView(ridesSoon: boolean) {
  const [stored, set] = useStored(
    ridesSoon ? "wayline.dayPanelView" : "wayline.panelView",
    { view: (ridesSoon ? "weather" : "elevation") as PanelView },
  );
  return [stored.view, (view: PanelView) => set({ view })] as const;
}

/** Whether the touch hint for adding a via point was used once. */
export function useTapHintSeen() {
  const [stored, set] = useStored("wayline.tapHint", { seen: false });
  return [stored.seen, () => set({ seen: true })] as const;
}

/** Whether the desktop hint for dragging the route was used once. */
export function useDragHintSeen() {
  const [stored, set] = useStored("wayline.dragHint", { seen: false });
  return [stored.seen, () => set({ seen: true })] as const;
}

export function useMapLayers() {
  return useStored("wayline.mapLayers", allOn);
}
