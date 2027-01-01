import { useQuery } from "@tanstack/react-query";
import {
  type BBox,
  distanceKm,
  type LonLat,
  type Place,
} from "@wayline/domain";
import { EndpointMarker, MapHint, MapLegend, RainLegend } from "@wayline/ui";
import { MousePointerClick } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type MapLayerMouseEvent,
  type MapRef,
  Marker,
} from "react-map-gl/maplibre";
import { AppMap, type MapPadding } from "../../components/map/AppMap";
import { useIsPhone } from "../../components/useIsPhone";
import { useServices } from "../../data/ServicesProvider";
import { AREA_LAYER, AreaLayer } from "./AreaLayer";
import type { AreaReach } from "./areas";
import { RouteShelfLayer } from "./RouteShelfLayer";
import { partLine, type ShelfRoute } from "./routeShelf";

const compactPadding: MapPadding = { top: 24, right: 80, bottom: 24, left: 32 };

/** A click means a place whose label is about this close, in pixels. */
const PICK_PX = 30;
/** Zoom for a single place: about 100 km around it. */
const ONE_PLACE_ZOOM = 8;
const AREA_CURSOR = "pointer";

function bboxCorners([w, s, e, n]: BBox): LonLat[] {
  return [
    [w, s],
    [e, n],
  ];
}

/** Corners of the area with route data. */
function useDataRegion() {
  const { network } = useServices();
  return useQuery({
    queryKey: ["newTrip", "dataRegion"],
    staleTime: Infinity,
    queryFn: async (): Promise<LonLat[]> =>
      bboxCorners((await network.manifest()).region.bbox),
  });
}

export function NewTripMap({
  start,
  end,
  next,
  onPick,
  shelf,
  areas,
}: {
  start: Place | null;
  end: Place | null;
  /** What the next click on the map sets. */
  next?: "start" | "end";
  /** A click on the map, with how far PICK_PX reaches there. */
  onPick?: (at: LonLat, nearKm: number) => Place | undefined;
  /** A signed route from the route shelf, with its stretch when selected. */
  shelf?: { route: ShelfRoute; selected: boolean; wet?: boolean };
  /** Areas by weather, faded over the max train time. A click picks one. */
  areas?: {
    areas: AreaReach[];
    attribution: string;
    /** Fit the areas in reach again when this changes. */
    fitKey: string;
    /** Highlighted, e.g. from the list. */
    hovered?: string;
    onPick: (id: string) => void;
  };
}) {
  const { t } = useTranslation("newTrip");
  const region = useDataRegion();
  const isPhone = useIsPhone();
  const mapRef = useRef<MapRef>(null);
  const places = [start, end].filter((p): p is Place => p !== null);
  const selectedRoute = shelf?.selected ? shelf.route : undefined;
  const stretchFit = useMemo(() => {
    const s = selectedRoute?.stretch;
    const part = s && selectedRoute.parts[s.part];
    return part && partLine(part, s.from.km, s.to.km);
  }, [selectedRoute]);

  // A start picked on the map stays where the user looked, so they can pick
  // the end next to it. Everything else moves the map to the places.
  const [picked, setPicked] = useState<string>();
  const [hoveredArea, setHoveredArea] = useState<string>();
  const key = places.map((p) => p.coord.join()).join(" ");
  const fromMap = places.length === 1 && key === picked;

  const areaId = (event: MapLayerMouseEvent) => {
    const feature = event.features?.find((f) => f.layer.id === AREA_LAYER);
    const id: unknown = feature?.properties?.id;
    return typeof id === "string" ? id : undefined;
  };

  const picking = onPick && {
    cursor: "crosshair",
    onClick: (event: MapLayerMouseEvent) => {
      const { x, y } = event.point;
      const near = event.target.unproject([x + PICK_PX, y]);
      const at: LonLat = [event.lngLat.lng, event.lngLat.lat];
      const place = onPick(at, distanceKm(at, [near.lng, near.lat]));
      if (place && !start) setPicked(place.coord.join());
    },
  };

  const areasInReach = areas?.areas
    .filter((a) => !a.over)
    .flatMap((a) => bboxCorners(a.area.bbox));
  const regionFit = areasInReach?.length ? areasInReach : (region.data ?? []);

  const byWeather = !!areas?.areas.some((a) => a.rain);
  const legend = byWeather && (
    <MapLegend>
      <RainLegend
        labels={{
          dry: t("rain.dry"),
          showers: t("rain.showers"),
          wet: t("rain.wet"),
        }}
        over={t("map.overMax")}
      />
    </MapLegend>
  );

  // Wait for the region, so the map opens on it instead of moving there.
  if (region.isPending) return null;
  return (
    <AppMap
      label={t("map.label")}
      fit={
        stretchFit ?? (places.length ? places.map((p) => p.coord) : regionFit)
      }
      fitKey={fromMap ? "" : key || areas?.fitKey}
      // One place: keep its surroundings in view, so the end can be picked.
      {...(!stretchFit &&
        places.length === 1 && { fitMaxZoom: ONE_PLACE_ZOOM })}
      mapRef={mapRef}
      network={areas ? "off" : "full"}
      hiddenLabels={places.map((p) => p.name)}
      {...(isPhone && { padding: compactPadding, controls: false })}
      {...picking}
      {...(areas && {
        interactiveLayerIds: [AREA_LAYER],
        ...(hoveredArea && { cursor: AREA_CURSOR }),
        onClick: (event: MapLayerMouseEvent) => {
          const area = areaId(event);
          if (area) areas.onPick(area);
        },
        onMouseMove: (event: MapLayerMouseEvent) =>
          setHoveredArea(areaId(event)),
        onMouseLeave: () => setHoveredArea(undefined),
      })}
      {...(legend && {
        overlay: (
          // Bottom left: clear of the hint and the attribution.
          <div className="absolute bottom-3 left-3 z-panel">{legend}</div>
        ),
      })}
      hint={
        next && (
          <MapHint icon={<MousePointerClick aria-hidden />}>
            {t(next === "start" ? "map.pickStart" : "map.pickEnd")}
          </MapHint>
        )
      }
    >
      {areas && (
        <AreaLayer
          areas={areas.areas}
          attribution={areas.attribution}
          color={byWeather ? "weather" : "reach"}
          {...((areas.hovered ?? hoveredArea) && {
            hovered: areas.hovered ?? hoveredArea,
          })}
        />
      )}
      {shelf && (
        <RouteShelfLayer
          route={shelf.route}
          selected={shelf.selected}
          wet={shelf.wet}
        />
      )}
      {places.map((place) => (
        <Marker
          key={place.name + place.coord.join()}
          longitude={place.coord[0]}
          latitude={place.coord[1]}
          anchor="left"
          offset={[-12, 0]}
        >
          <EndpointMarker
            name={place.name}
            station={place.kind === "station"}
          />
        </Marker>
      ))}
    </AppMap>
  );
}
