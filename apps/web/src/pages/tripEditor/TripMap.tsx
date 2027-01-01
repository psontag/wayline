import {
  decodeLine,
  type Leg,
  type LonLat,
  type Place,
  type Trip,
} from "@wayline/domain";
import {
  type Format,
  GhostViaMarker,
  HoverMarker,
  MapHint,
  PlaceBar,
  PlacePin,
  PointMenu,
  PreviewLabel,
  type RouteColor,
  useFormat,
  useThemeTokens,
  ViaActions,
  ViaMarker,
} from "@wayline/ui";
import type { FeatureCollection, LineString } from "geojson";
import { Flag, MapPin, Route } from "lucide-react";
import type { FilterSpecification } from "maplibre-gl";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  Layer,
  type MapLayerMouseEvent,
  type MapRef,
  Marker,
  Source,
} from "react-map-gl/maplibre";
import {
  AppMap,
  type AppMapProps,
  MapLayer,
  type MapPadding,
} from "../../components/map/AppMap";
import { townOf } from "../../components/placeLabels";
import { isTyping, useLastPointer } from "../../components/useLastPointer";
import { nearestOnLine, useRouteDrag } from "../../components/useRouteDrag";
import type { MapHotel } from "./mapTypes";
import { useDragHintSeen, useTapHintSeen } from "./mapView";
import { bedsNear, nearestTown, useTripPlaces } from "./stopChoices";
import {
  nearestLeg,
  type NewVia,
  type ViaPreview,
  type ViaTarget,
} from "./routeEdits";
import type { SpotAnchor } from "../../components/map/spot";
import { usePointMenu } from "./usePointMenu";
import type { MapStation } from "./stations";
import { dayContext } from "./stageWeather";
import { TripMarkers } from "./TripMarkers";
import type { WeatherField } from "../../components/map/weatherGrid";
import { WeatherLayers } from "../../components/map/WeatherLayers";
import { type LiveVia, useViaPlacing, useViaPreview } from "./useViaPlacing";

export type { MapPadding };

const lineLayout = { "line-cap": "round", "line-join": "round" } as const;

/** The point menu offers towns this close to the spot. */
const TOWN_KM = 5;
/** Meters ridden twice from which a preview says so. */
const TWICE_M = 500;

// Keeps the menu clear of the finger or cursor.
const SPOT_OFFSET: Record<SpotAnchor, [number, number]> = {
  "top-left": [8, 8],
  "top-right": [-8, 8],
  "bottom-left": [8, -8],
  "bottom-right": [-8, -8],
};

/** Where a choice ends the day, if not at the stop. */
export type MapAlternative = {
  /** The choice's id. */
  id: string;
  place: Place;
  label: string;
  /** Places to sleep there, if known. */
  beds?: number;
  color?: RouteColor;
};

/** A town with hotels the selected day could end in. */
export type MapTown = {
  id: string;
  place: Place;
  hotels: number;
  /** What picking it does, for screen readers. */
  label: string;
};

export type TownLayer = {
  towns: MapTown[];
  /** Id of the town being previewed. */
  previewed?: string;
  /** Shown next to the previewed town, e.g. how the days change. */
  preview?: ReactNode;
  onHover: (id: string | undefined) => void;
  onPick: (id: string) => void;
};

// Stable, so the memo of the map data keeps.
const NO_CHOICES: MapChoice[] = [];

/** Another stop or another way for the selected day, as it would be. */
export type MapChoice = {
  id: string;
  /** The same as its swatch in the table. */
  color: RouteColor;
  line: LonLat[];
  /** The next day. Missing when it stays, as for a way. */
  nextLine?: LonLat[];
};

export type TripMapProps = {
  trip: Trip;
  selected: number;
  /** Whole trip: every day at full strength, the hovered one stands out. */
  overview?: boolean;
  /** Looks for stops for the last day. The map zooms to them. */
  findingStops?: boolean;
  onSelect: (index: number) => void;
  /** Day under the pointer in the day list. */
  hovered?: number;
  /** Other towns the selected day can end in. */
  alternatives?: MapAlternative[];
  /** Called with the id of the choice. */
  onPickAlternative?: (id: string) => void;
  onHoverAlternative?: (id: string | undefined) => void;
  /** Other routes for the selected day, each in its color. */
  choices?: MapChoice[];
  /** The choice to show strong, with the next day, e.g. a hovered one. */
  hoveredChoice?: string;
  /** Towns with hotels the selected day could end in. */
  towns?: TownLayer;
  /** Hotels near the end stop of the selected day. */
  hotels?: MapHotel[];
  selectedHotelId?: string;
  onSelectHotel?: (osmId: string) => void;
  /** Saves or unsaves a hotel. Without it, hotel cards have no save button. */
  onToggleSaveHotel?: (osmId: string) => void;
  /** Train stations along the trip. */
  stations?: MapStation[];
  /** Point that follows the elevation crosshair. */
  hover?: LonLat;
  /** Part of the route to show stronger, e.g. a hovered climb. */
  highlight?: LonLat[];
  /** Space around the trip when the map fits it, e.g. for a sheet. */
  padding?: MapPadding;
  /** Zoom buttons. Phones zoom with two fingers. */
  controls?: boolean;
  /** Overlays, e.g. a toast. */
  children?: ReactNode;
  /** Route edits of the selected stage. Without them, the route is fixed. */
  route?: RouteEditing;
  /** Rain and wind over the map, at one hour. */
  weather?: { field: WeatherField; rain: boolean; wind: boolean };
  /** Layers to turn on and off, in a menu under the zoom buttons. */
  layers?: AppMapProps["layers"];
  /** Signed cycling routes. */
  network?: AppMapProps["network"];
};

export type RouteEditing = {
  /** Route through a point while it is placed or dragged. Not saved. */
  preview: (target: ViaTarget, at: LonLat) => Promise<ViaPreview | undefined>;
  /** Resolves when the edit is saved. */
  onAddVia: (target: NewVia, at: LonLat) => Promise<void>;
  onMoveVia: (coord: LonLat, at: LonLat) => Promise<void>;
  /** The half of the map where a point was dropped, e.g. to keep it clear. */
  onDropped?: (half: "top" | "bottom") => void;
  /** Called with true while a point is placed with the pin, e.g. to lower a sheet. */
  onPlacingChange?: (placing: boolean) => void;
  onRemoveVia: (coord: LonLat) => void;
  /** Legs of the stage while a via point is placed or dragged, else undefined. */
  onPreviewChange?: (legs: Leg[] | undefined) => void;
  /** Moves the end of the selected day. Without it, the point menu has no "End day here". */
  onEndDayAt?: (place: Place) => void;
  /** Moves the start of the selected day. Without it, the point menu has no "Start day here". */
  onStartDayAt?: (place: Place) => void;
  /** Via point of the selected stage that shows its actions. */
  selectedVia?: number;
  onSelectVia: (index: number | undefined) => void;
  /** Parts of the proposed route that differ, drawn as a soft grey line. */
  proposed: LonLat[][];
  /** Show the proposed route stronger. */
  proposedHighlighted?: boolean;
};

/** Trip on the map, days in the colors of the day list. The selected day is full strength. */
export function TripMap({
  trip,
  selected,
  overview = false,
  findingStops = false,
  onSelect,
  hovered,
  alternatives = [],
  onPickAlternative,
  onHoverAlternative,
  choices = NO_CHOICES,
  hoveredChoice,
  towns,
  hotels = [],
  selectedHotelId,
  onSelectHotel,
  onToggleSaveHotel,
  stations = [],
  hover,
  highlight,
  padding,
  controls = true,
  children,
  route,
  weather,
  layers,
  network,
}: TripMapProps) {
  const { t } = useTranslation("tripEditor");
  const tokens = useThemeTokens();
  const mapRef = useRef<MapRef>(null);

  const lines = useMemo(
    () =>
      trip.stages.map((stage) =>
        stage.legs.flatMap((leg) => decodeLine(leg.geometry)),
      ),
    [trip.stages],
  );

  const shown = overview
    ? undefined
    : choices.find((c) => c.id === hoveredChoice);
  const previewing = !!shown;
  const previewsNext = !!shown?.nextLine;

  const data = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: lines.map((coordinates, index) => ({
        type: "Feature",
        properties: {
          index,
          color: index % 2 ? tokens.stageB : tokens.stageA,
          selected: overview
            ? hovered === undefined || hovered === index
            : index === selected && !previewing,
          hovered: index === hovered,
          // The route a previewed choice would replace.
          dim:
            previewing &&
            (index === selected || (previewsNext && index === selected + 1)),
        },
        geometry: { type: "LineString", coordinates },
      })),
    }),
    [
      lines,
      selected,
      hovered,
      overview,
      previewing,
      previewsNext,
      tokens.stageA,
      tokens.stageB,
    ],
  );

  const choicesData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: overview
        ? []
        : choices.flatMap(({ id, color, line }) =>
            id === hoveredChoice || line.length < 2
              ? []
              : [
                  {
                    type: "Feature",
                    properties: { color: tokens[color] },
                    geometry: { type: "LineString", coordinates: line },
                  },
                ],
          ),
    }),
    [overview, choices, hoveredChoice, tokens],
  );

  const choicePreviewData = useMemo<FeatureCollection<LineString>>(() => {
    const parts = shown
      ? [
          { line: shown.line, next: false },
          { line: shown.nextLine, next: true },
        ]
      : [];
    return {
      type: "FeatureCollection",
      features: parts.flatMap(({ line, next }) =>
        shown && line && line.length > 1
          ? [
              {
                type: "Feature",
                properties: { next, color: tokens[shown.color] },
                geometry: { type: "LineString", coordinates: line },
              },
            ]
          : [],
      ),
    };
  }, [shown, tokens]);

  // Legs of the selected stage, to drag the route.
  const legLines = useMemo(
    () =>
      (trip.stages[selected]?.legs ?? []).map((leg) =>
        decodeLine(leg.geometry),
      ),
    [trip.stages, selected],
  );
  const legData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: legLines.map((coordinates, leg) => ({
        type: "Feature",
        properties: { leg },
        geometry: { type: "LineString", coordinates },
      })),
    }),
    [legLines],
  );
  // A dropped point keeps its preview until the edit is saved. Else the old
  // route would show for a moment.
  const [dropped, setDropped] = useState<LiveVia>();
  const drop = (live: LiveVia, saved: Promise<void>) => {
    const map = mapRef.current;
    if (map) {
      const { clientHeight } = map.getContainer();
      route?.onDropped?.(
        map.project(live.at).y > clientHeight / 2 ? "bottom" : "top",
      );
    }
    setDropped(live);
    void saved.then(() => setDropped((d) => (d === live ? undefined : d)));
  };
  // A mouse drags the line to add a via point. A finger taps it, because
  // a drag pans the map.
  const [pointer, pointerKind] = useLastPointer();
  const routeDrag = useRouteDrag({
    mapRef,
    lines: legLines,
    enabled: !!route,
    pointer,
    onDrop: ({ leg, from, at }) => {
      const target = { leg, from };
      if (route) drop({ target, at }, route.onAddVia(target, at));
    },
  });
  const { drag, ghost } = routeDrag;
  const ghostAt = drag?.at ?? ghost;

  // A via point dragged with the mouse.
  const [viaDrag, setViaDrag] = useState<LiveVia>();
  // The latest route edits, so handlers and effects do not go stale.
  const routeRef = useRef(route);
  useEffect(() => {
    routeRef.current = route;
  });
  // A point placed with the pin: on touch, or from the spot menu.
  const placer = useViaPlacing(mapRef);
  const { placing } = placer;
  // "Route via here" for a spot off the route.
  const spotMenu = usePointMenu(!!route && !placing);
  const spot = spotMenu.spot;
  const spotLeg = spot && nearestLeg(legLines, spot.at);
  const lineDrag = useMemo<LiveVia | undefined>(
    () => drag && { target: { leg: drag.leg, from: drag.from }, at: drag.at },
    [drag],
  );
  const mouseDrag = lineDrag ?? viaDrag;
  const live = mouseDrag ?? placing ?? dropped;
  const preview = useViaPreview(live, route?.preview);
  const previewLegs = preview?.legs;
  const moving = viaDrag ?? dropped;
  /** Where a via point shows: under the pointer, or where it was dropped. */
  const viaAt = (coord: LonLat) =>
    moving && "via" in moving.target && moving.target.via === coord
      ? moving.at
      : coord;
  useEffect(() => {
    routeRef.current?.onPreviewChange?.(previewLegs);
  }, [previewLegs]);
  const places = useTripPlaces(trip);
  const town = spot && places && nearestTown(places.towns, spot.at, TOWN_KM);
  const previewData = useMemo<FeatureCollection<LineString>>(() => {
    const newVia = drag
      ? { leg: drag.leg, at: drag.at }
      : dropped && "leg" in dropped.target
        ? { leg: dropped.target.leg, at: dropped.at }
        : undefined;
    const leg = newVia && trip.stages[selected]?.legs[newVia.leg];
    // Until the first route comes back, a line drag shows a straight line.
    const coordinates =
      preview?.line ?? (leg ? [leg.from, newVia.at, leg.to] : []);
    return {
      type: "FeatureCollection",
      features: coordinates.length
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates },
            },
          ]
        : [],
    };
  }, [preview, drag, dropped, trip.stages, selected]);
  const format = useFormat();
  const delta = preview && formatDelta(t, format, preview);
  const warning =
    preview && preview.twice >= TWICE_M
      ? t("place.twice", { distance: format.distance(preview.twice) })
      : undefined;
  const proposedData = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: (route?.proposed ?? []).map((coordinates) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates },
      })),
    }),
    [route?.proposed],
  );
  // A via marker drag can end with a click on it. That must not select it.
  const draggedVia = useRef(false);

  const selectedVia = route?.selectedVia;
  const selectedCoord =
    selectedVia === undefined
      ? undefined
      : trip.stages[selected]?.via[selectedVia]?.coord;

  const isPlacing = !!placing;
  const [tapHintSeen, setTapHintSeen] = useTapHintSeen();
  const [dragHintSeen, setDragHintSeen] = useDragHintSeen();
  // Once the route was dragged, the hint has done its job.
  const isDragging = !!mouseDrag;
  useEffect(() => {
    if (isDragging && !dragHintSeen) setDragHintSeen();
  }, [isDragging, dragHintSeen, setDragHintSeen]);
  useEffect(() => {
    routeRef.current?.onPlacingChange?.(isPlacing);
  }, [isPlacing]);
  // Once a via point was placed by touch, the hint has done its job.
  useEffect(() => {
    if (isPlacing && !tapHintSeen) setTapHintSeen();
  }, [isPlacing, tapHintSeen, setTapHintSeen]);
  const stopPlacing = placer.stop;
  useEffect(() => {
    if (!isPlacing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") stopPlacing();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isPlacing, stopPlacing]);
  const finishPlacing = () => {
    if (!placing || !route) return;
    const { target, at } = placing;
    drop(
      placing,
      "leg" in target
        ? route.onAddVia(target, at)
        : route.onMoveVia(target.via, at),
    );
    placer.stop();
  };
  useEffect(() => {
    if (!selectedCoord) return;
    const onKey = (event: KeyboardEvent) => {
      const edits = routeRef.current;
      if (!edits || isTyping(event.target)) return;
      if (event.key === "Escape") edits.onSelectVia(undefined);
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        edits.onSelectVia(undefined);
        edits.onRemoveVia(selectedCoord);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedCoord]);

  // Zoom to the stage when the selection changes, keeping its stop choices
  // and hotels in view. Not while the route is edited.
  const dragging = !!live;
  const fitView = overview ? "trip" : `${selected} ${findingStops}`;
  // Also when options show up, e.g. other ways or train stops once found.
  const fitOptions = `${alternatives.length} ${choices.length > 0}`;
  const [fitted, setFitted] = useState({
    view: fitView,
    options: fitOptions,
    stages: trip.stages,
  });
  // Every edit searches the options again. The map keeps its view then.
  if (
    !dragging &&
    (fitted.view !== fitView ||
      (fitted.options !== fitOptions && fitted.stages === trip.stages))
  )
    setFitted({ view: fitView, options: fitOptions, stages: trip.stages });
  const fit = [
    ...(overview ? lines.flat() : (lines[selected] ?? [])),
    ...alternatives.map(({ place }) => place.coord),
    ...hotels.map((hotel) => hotel.coord),
    ...(overview ? [] : choices.flatMap((choice) => choice.line)),
  ];

  const first = trip.stages[0];
  const hiddenLabels = [
    ...(first ? [first.start.name] : []),
    ...trip.stages.map((stage) => stage.end.name),
    ...alternatives.map(({ place }) => place.name),
    ...stations.map(({ name }) => name),
  ].flatMap((name) => [name, townOf(name)]);

  const onClick = (event: MapLayerMouseEvent) => {
    const props = event.features?.[0]?.properties;
    const map = mapRef.current;
    // While placing, the map only moves.
    if (placing) return;
    if (spot) {
      spotMenu.close();
      return;
    }
    // Clicks on markers also reach the map. A click on the map itself only
    // clears the selected via point, so a tap meant to close it adds nothing.
    if (selectedVia !== undefined && map) {
      if (event.originalEvent.target === map.getCanvas()) {
        route?.onSelectVia(undefined);
      }
      return;
    }
    if (
      typeof props?.leg === "number" &&
      pointer.current === "touch" &&
      route
    ) {
      const line = legLines[props.leg];
      if (map && line) {
        const from = nearestOnLine(map, line, event.point);
        placer.start({ leg: props.leg, from }, from);
      }
      return;
    }
    const index = props?.index;
    if (typeof index === "number") onSelect(index);
  };

  const isSelected: FilterSpecification = ["==", ["get", "selected"], true];
  const notSelected: FilterSpecification = ["==", ["get", "selected"], false];

  return (
    <AppMap
      label={t("map.label", {
        context: dayContext(trip),
        day: selected + 1,
      })}
      fit={fit}
      fitKey={[fitted.view, fitted.options]}
      // A link with ?stage=n opens on that day, not on the whole trip.
      initialFit={overview ? lines.flat() : (lines[selected] ?? [])}
      padding={padding}
      hiddenLabels={hiddenLabels}
      legend={
        route?.proposed.length
          ? [{ label: t("map.proposed"), line: "proposed" }]
          : []
      }
      controls={controls}
      layers={layers}
      network={network}
      events={spotMenu.events}
      hint={
        route &&
        (pointerKind === "touch"
          ? (placing || !tapHintSeen) && (
              <MapHint icon={<Route aria-hidden />}>
                {placing ? t("place.hint") : t("map.tapHint")}
              </MapHint>
            )
          : !overview &&
            !dragHintSeen && (
              <MapHint icon={<Route aria-hidden />}>
                {t("map.dragHint")}
              </MapHint>
            ))
      }
      overlay={
        <>
          {children}
          {placing && (
            // High enough to leave the attribution in the corner visible.
            <div className="absolute inset-x-3 bottom-10 z-panel flex justify-center">
              <PlaceBar
                title={t("leg" in placing.target ? "place.add" : "place.move")}
                detail={delta}
                warning={warning}
                cancelLabel={t("place.cancel")}
                doneLabel={t("place.done")}
                onCancel={placer.stop}
                onDone={finishPlacing}
              />
            </div>
          )}
        </>
      }
      mapRef={mapRef}
      interactiveLayerIds={["stage-hit", "leg-hit"]}
      cursor={drag ? "grabbing" : ghost ? "grab" : undefined}
      onClick={onClick}
      onMouseMove={routeDrag.onMouseMove}
      onMouseDown={routeDrag.onMouseDown}
      onMouseLeave={routeDrag.onMouseLeave}
    >
      {/* First, so it sits below the routes. */}
      {weather && <WeatherLayers {...weather} />}
      <Source id="proposed" type="geojson" data={proposedData}>
        <MapLayer
          id="proposed-line"
          type="line"
          layout={lineLayout}
          paint={{
            "line-color": tokens.proposed,
            "line-width": 8,
            "line-opacity": route?.proposedHighlighted ? 0.6 : 0.3,
          }}
        />
      </Source>
      {/* Below the days: where a choice follows the route, the route shows. */}
      <Source id="choices" type="geojson" data={choicesData}>
        <MapLayer
          id="choice-line"
          type="line"
          layout={lineLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 4,
            "line-opacity": previewing ? 0.35 : 0.75,
          }}
        />
      </Source>
      <Source id="stages" type="geojson" data={data}>
        <MapLayer
          id="stage-line"
          type="line"
          filter={notSelected}
          layout={lineLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 5,
            "line-opacity": [
              "case",
              ["get", "dim"],
              0.35,
              ["get", "hovered"],
              0.85,
              0.45,
            ],
          }}
        />
        <MapLayer
          id="selected-casing"
          type="line"
          filter={isSelected}
          layout={lineLayout}
          paint={{ "line-color": tokens.routeOutline, "line-width": 8 }}
        />
        <MapLayer
          id="selected-line"
          type="line"
          filter={isSelected}
          layout={lineLayout}
          paint={{ "line-color": ["get", "color"], "line-width": 5.5 }}
        />
        <Layer
          id="stage-hit"
          type="line"
          layout={lineLayout}
          paint={{
            "line-color": tokens.route,
            "line-width": 18,
            "line-opacity": 0,
          }}
        />
      </Source>
      <Source id="choice-preview" type="geojson" data={choicePreviewData}>
        <MapLayer
          id="choice-preview-next"
          type="line"
          filter={["==", ["get", "next"], true]}
          layout={lineLayout}
          paint={{
            "line-color": ["get", "color"],
            "line-width": 5,
            // The round caps fill part of each gap.
            "line-dasharray": [0.8, 2],
          }}
        />
        <MapLayer
          id="choice-preview-casing"
          type="line"
          filter={["==", ["get", "next"], false]}
          layout={lineLayout}
          paint={{ "line-color": tokens.routeOutline, "line-width": 8 }}
        />
        <MapLayer
          id="choice-preview-line"
          type="line"
          filter={["==", ["get", "next"], false]}
          layout={lineLayout}
          paint={{ "line-color": ["get", "color"], "line-width": 5.5 }}
        />
      </Source>
      {highlight && highlight.length > 1 && (
        <Source
          id="highlight"
          type="geojson"
          data={{
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: highlight },
          }}
        >
          <MapLayer
            id="highlight-halo"
            type="line"
            layout={lineLayout}
            paint={{ "line-color": tokens.surface, "line-width": 12 }}
          />
          <MapLayer
            id="highlight-line"
            type="line"
            layout={lineLayout}
            paint={{ "line-color": tokens.routeHighlight, "line-width": 6 }}
          />
        </Source>
      )}
      <Source id="legs" type="geojson" data={legData}>
        <Layer
          id="leg-hit"
          type="line"
          layout={lineLayout}
          paint={{
            "line-color": tokens.route,
            "line-width": 20,
            "line-opacity": 0,
          }}
        />
      </Source>
      <Source id="drag-preview" type="geojson" data={previewData}>
        <Layer
          id="drag-preview"
          type="line"
          layout={lineLayout}
          paint={{
            "line-color": tokens.viaPoint,
            "line-width": 4,
            "line-dasharray": [1, 1.5],
          }}
        />
      </Source>

      <TripMarkers
        trip={trip}
        selected={selected}
        overview={overview}
        onSelect={onSelect}
        alternatives={alternatives}
        onPickAlternative={onPickAlternative}
        {...(onHoverAlternative && { onHoverAlternative })}
        {...(shown && { previewStop: shown.id })}
        {...(towns && !overview && { towns })}
        stations={stations}
        hotels={hotels}
        selectedHotelId={selectedHotelId}
        onSelectHotel={onSelectHotel}
        onToggleSaveHotel={onToggleSaveHotel}
      />
      {route &&
        !previewing &&
        trip.stages[selected]?.via.map((via, index) => (
          <Marker
            // Index keys keep the marker while its point moves.
            key={index}
            // While it moves too: each render puts the marker where this says.
            longitude={viaAt(via.coord)[0]}
            latitude={viaAt(via.coord)[1]}
            // On touch, Move places it with the pin instead.
            draggable={pointerKind === "mouse" && !placing}
            onDragStart={() => (draggedVia.current = true)}
            onDrag={(e) =>
              setViaDrag({
                target: { via: via.coord },
                at: [e.lngLat.lng, e.lngLat.lat],
              })
            }
            onDragEnd={(e) => {
              setViaDrag(undefined);
              const at: LonLat = [e.lngLat.lng, e.lngLat.lat];
              drop(
                { target: { via: via.coord }, at },
                route.onMoveVia(via.coord, at),
              );
              // The click, if any, comes right after the drag ends.
              setTimeout(() => (draggedVia.current = false));
            }}
            style={{ zIndex: 6 }}
          >
            <ViaMarker
              aria-label={t("map.via", { n: index + 1 })}
              selected={index === selectedVia}
              onClick={() =>
                !draggedVia.current &&
                route.onSelectVia(index === selectedVia ? undefined : index)
              }
            />
          </Marker>
        ))}
      {route && selectedVia !== undefined && !placing && (
        <ViaActionsMarker
          route={route}
          via={trip.stages[selected]?.via[selectedVia]?.coord}
          n={selectedVia + 1}
          onMove={
            pointerKind === "touch"
              ? (coord) => {
                  route.onSelectVia(undefined);
                  placer.start({ via: coord }, coord);
                }
              : undefined
          }
        />
      )}
      {route && spot && (
        <Marker
          longitude={spot.at[0]}
          latitude={spot.at[1]}
          anchor={spot.anchor}
          offset={SPOT_OFFSET[spot.anchor]}
          style={{ zIndex: 9 }}
        >
          <PointMenu
            label={t("spot.label")}
            heading={
              town
                ? {
                    title: town.place.name,
                    detail: t("spot.townDetail", {
                      distance: format.distance(town.km * 1000),
                      count: places
                        ? bedsNear(places.hotels, town.place.coord).total
                        : 0,
                    }),
                  }
                : { title: t("spot.label"), detail: t("spot.noTown") }
            }
            items={[
              ...(spotLeg
                ? [
                    {
                      label: t("spot.routeHere"),
                      detail: t("spot.off", {
                        distance: format.distance(spotLeg.km * 1000),
                      }),
                      icon: <Route aria-hidden />,
                      onSelect: () => {
                        spotMenu.close();
                        route.onSelectVia(undefined);
                        placer.start(
                          { leg: spotLeg.leg, from: spot.at },
                          spot.at,
                        );
                      },
                    },
                  ]
                : []),
              ...(town && !overview && route.onEndDayAt
                ? [
                    {
                      label: t("spot.endDay", {
                        context: dayContext(trip),
                        day: selected + 1,
                      }),
                      detail: t("spot.moveTo", { town: town.place.name }),
                      icon: <Flag aria-hidden />,
                      onSelect: () => {
                        spotMenu.close();
                        route.onEndDayAt?.(town.place);
                      },
                    },
                  ]
                : []),
              ...(town && !overview && route.onStartDayAt
                ? [
                    {
                      label: t("spot.startDay", { day: selected + 1 }),
                      detail: t("spot.moveTo", { town: town.place.name }),
                      icon: <MapPin aria-hidden />,
                      onSelect: () => {
                        spotMenu.close();
                        route.onStartDayAt?.(town.place);
                      },
                    },
                  ]
                : []),
            ]}
          />
        </Marker>
      )}
      {placing && (
        <Marker
          longitude={placing.at[0]}
          latitude={placing.at[1]}
          anchor="bottom"
          // The tip of the pin, not its bottom edge, marks the spot.
          offset={[0, 4]}
          style={{ zIndex: 8, pointerEvents: "none" }}
        >
          <PlacePin />
        </Marker>
      )}
      {mouseDrag && delta && (
        <Marker
          longitude={mouseDrag.at[0]}
          latitude={mouseDrag.at[1]}
          anchor="top-left"
          offset={[16, 16]}
          style={{ zIndex: 8, pointerEvents: "none" }}
        >
          <PreviewLabel warning={warning}>{delta}</PreviewLabel>
        </Marker>
      )}
      {ghostAt && (
        <Marker
          longitude={ghostAt[0]}
          latitude={ghostAt[1]}
          style={{ zIndex: 6, pointerEvents: "none" }}
        >
          <GhostViaMarker />
        </Marker>
      )}
      {hover && (
        <Marker longitude={hover[0]} latitude={hover[1]} style={{ zIndex: 6 }}>
          <HoverMarker />
        </Marker>
      )}
    </AppMap>
  );
}

/** Actions of the selected via point, above its marker. */
function ViaActionsMarker({
  route,
  via,
  n,
  onMove,
}: {
  route: RouteEditing;
  via: LonLat | undefined;
  n: number;
  onMove?: (coord: LonLat) => void;
}) {
  const { t } = useTranslation("tripEditor");
  if (!via) return null;
  return (
    <Marker
      longitude={via[0]}
      latitude={via[1]}
      anchor="bottom"
      // Clears the 44 px button of the via marker.
      offset={[0, -24]}
      style={{ zIndex: 7 }}
    >
      <ViaActions
        label={t("via.name", { n })}
        removeLabel={t("via.remove")}
        onRemove={() => {
          route.onSelectVia(undefined);
          route.onRemoveVia(via);
        }}
        moveLabel={t("via.move")}
        onMove={onMove && (() => onMove(via))}
      />
    </Marker>
  );
}

/** "+6 km · +120 m": how much longer and hillier the day gets. */
/** Change in km and climbing, e.g. "+3.2 km · −40 m". */
export function formatDelta(
  t: TFunction<"tripEditor">,
  format: Format,
  { distance, ascent }: { distance: number; ascent: number },
) {
  const signed = (value: number, text: string) =>
    t(value < 0 ? "place.less" : "place.more", { value: text });
  return t("place.delta", {
    distance: signed(distance, format.distance(Math.abs(distance))),
    ascent: signed(ascent, format.elevation(Math.abs(Math.round(ascent)))),
  });
}
