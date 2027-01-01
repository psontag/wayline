import { routePoints } from "@wayline/domain";
import { PointMenu, useFormat, useThemeTokens } from "@wayline/ui";
import type { FeatureCollection } from "geojson";
import type { FilterSpecification } from "maplibre-gl";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Layer,
  type MapLayerMouseEvent,
  Marker,
  Source,
} from "react-map-gl/maplibre";
import { AppMap, MapLayer } from "../../components/map/AppMap";
import { type Spot, spotOf } from "../../components/map/spot";
import { useTrip } from "../../data/queries";
import { type MapTrip, tripColor } from "./tripView";

const lineLayout = { "line-cap": "round", "line-join": "round" } as const;
const flatLayout = { "line-cap": "butt", "line-join": "round" } as const;
const padding = { top: 48, right: 64, bottom: 72, left: 48 };

const styled = (style: MapTrip["style"]): FilterSpecification => [
  "all",
  ["==", ["get", "style"], style],
  ["==", ["get", "active"], false],
];
// Neutral, because each trip has its own color.
const legendLines = [
  ["planned", "solid"],
  ["wanted", "dashed"],
  ["completed", "thin"],
  ["draft", "dotted"],
] as const;
const active: FilterSpecification = ["==", ["get", "active"], true];

/** All listed trips as lines. A click opens the trip in the list. */
export function TripsMap({
  trips,
  open,
  marked,
  onOpen,
  onHover,
}: {
  trips: MapTrip[];
  /** The open trip. The map zooms to it. */
  open: string | undefined;
  /** Hovered and selected trips, drawn on top. */
  marked: string[];
  onOpen: (id: string) => void;
  onHover: (id: string | undefined) => void;
}) {
  const { t } = useTranslation("tripList");
  const format = useFormat();
  const tokens = useThemeTokens();
  const [chooser, setChooser] = useState<Spot & { ids: string[] }>();
  const exact = useTrip(open ?? "", !!open).data;
  const exactLine = useMemo(
    () =>
      exact &&
      routePoints(exact.stages.flatMap((s) => s.legs)).map((p) => p.coord),
    [exact],
  );
  const openTrip = trips.find(({ trip }) => trip.id === open)?.trip;

  const data = useMemo<FeatureCollection>(() => {
    const features = trips.flatMap(({ trip, style }) => {
      const line =
        trip.id === open && exactLine?.length ? exactLine : trip.preview;
      const start = line[0];
      if (!start) return [];
      const properties = {
        id: trip.id,
        style,
        active: trip.id === open || marked.includes(trip.id),
        color:
          style === "draft" ? tokens.textMuted : tokens[tripColor(trip.id)],
      };
      return [
        {
          type: "Feature" as const,
          properties,
          geometry: { type: "LineString" as const, coordinates: line },
        },
        {
          type: "Feature" as const,
          properties,
          geometry: { type: "Point" as const, coordinates: start },
        },
      ];
    });
    return { type: "FeatureCollection", features };
  }, [trips, open, marked, exactLine, tokens]);

  const fit = openTrip?.preview ?? trips.flatMap(({ trip }) => trip.preview);
  const fitKey = openTrip?.id ?? trips.map(({ trip }) => trip.id);

  const idsAt = (event: MapLayerMouseEvent) => [
    ...new Set((event.features ?? []).map((f) => String(f.properties["id"]))),
  ];
  const onClick = (event: MapLayerMouseEvent) => {
    // Clicks in the chooser also reach the map.
    if (event.originalEvent.target !== event.target.getCanvas()) return;
    const ids = idsAt(event);
    const [only] = ids;
    setChooser(ids.length > 1 ? { ...spotOf(event), ids } : undefined);
    if (ids.length === 1 && only) onOpen(only);
  };
  const chosen = chooser
    ? trips.filter(({ trip }) => chooser.ids.includes(trip.id))
    : [];

  // Other trips step back while one is open.
  const faded = openTrip ? 0.35 : 1;

  return (
    <AppMap
      label={t("map.label")}
      fit={fit}
      fitKey={fitKey}
      padding={padding}
      network="off"
      legend={legendLines
        .filter(([style]) => trips.some((trip) => trip.style === style))
        .map(([style, line]) => ({ label: t(`group.${style}`), line }))}
      interactiveLayerIds={["trip-hit", "trip-start-hit"]}
      onClick={onClick}
      onMouseMove={(event) => onHover(idsAt(event)[0])}
      onMouseLeave={() => onHover(undefined)}
    >
      <Source id="trips" type="geojson" data={data}>
        <MapLayer
          id="trip-completed"
          type="line"
          filter={styled("completed")}
          layout={lineLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 2,
            "line-opacity": 0.8 * faded,
          }}
        />
        <MapLayer
          id="trip-draft"
          type="line"
          filter={styled("draft")}
          layout={flatLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 2.5,
            "line-dasharray": [1, 1],
            "line-opacity": faded,
          }}
        />
        <MapLayer
          id="trip-wanted"
          type="line"
          filter={styled("wanted")}
          layout={flatLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 3,
            "line-dasharray": [2.5, 1.2],
            "line-opacity": faded,
          }}
        />
        <MapLayer
          id="trip-planned"
          type="line"
          filter={styled("planned")}
          layout={lineLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 4.5,
            "line-opacity": faded,
          }}
        />
        <MapLayer
          id="trip-active-casing"
          type="line"
          filter={active}
          layout={lineLayout}
          paint={{ "line-color": tokens.routeOutline, "line-width": 8 }}
        />
        <MapLayer
          id="trip-active"
          type="line"
          filter={active}
          layout={lineLayout}
          paint={{ "line-color": ["get", "color"], "line-width": 5 }}
        />
        {/* Keeps short trips visible when the map is zoomed out. */}
        <MapLayer
          id="trip-start"
          type="circle"
          filter={["==", ["geometry-type"], "Point"]}
          paint={{
            "circle-color": ["get", "color"],
            "circle-radius": ["case", ["get", "active"], 6, 4.5],
            "circle-stroke-color": tokens.surface,
            "circle-stroke-width": 1.5,
            "circle-opacity": ["case", ["get", "active"], 1, faded],
            "circle-stroke-opacity": ["case", ["get", "active"], 1, faded],
          }}
        />
        <Layer
          id="trip-hit"
          type="line"
          paint={{
            "line-color": tokens.route,
            "line-width": 16,
            "line-opacity": 0,
          }}
        />
        <Layer
          id="trip-start-hit"
          type="circle"
          filter={["==", ["geometry-type"], "Point"]}
          paint={{ "circle-radius": 12, "circle-opacity": 0 }}
        />
      </Source>
      {chooser && chosen.length > 0 && (
        <Marker
          longitude={chooser.at[0]}
          latitude={chooser.at[1]}
          anchor={chooser.anchor}
          style={{ zIndex: 9 }}
        >
          <PointMenu
            label={t("map.here", { count: chosen.length })}
            heading={{ title: t("map.here", { count: chosen.length }) }}
            items={chosen.map(({ trip }) => ({
              id: trip.id,
              label: trip.name,
              detail: format.distance(trip.stats.distance),
              onSelect: () => {
                setChooser(undefined);
                onOpen(trip.id);
              },
            }))}
          />
        </Marker>
      )}
    </AppMap>
  );
}
