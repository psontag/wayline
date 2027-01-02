import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  addDays,
  type LonLat,
  type Place,
  routePoints,
  type Trip,
} from "@wayline/domain";
import { Planners } from "@wayline/planner";
import { OsmLodging, TiledNetworkSource } from "@wayline/providers";
import { fileRouting } from "../../../packages/planner/bench/routing";
import { multiRequests } from "../../web/src/pages/multiTrip/multiTrip";
import {
  nearestPlace,
  placeOptions,
  searchPlaces,
} from "../../web/src/pages/newTrip/places";
import {
  moveStop,
  routedStageIfEnding,
  stageLine,
} from "../../web/src/pages/tripEditor/edits";
import { type FoundHotel, kmToLine, type Precision, sameHotel } from "./hotel";
import type { TripView } from "./view/types";

/** Says what went wrong in words Claude can pass on. */
export class PlanningError extends Error {}

/** A hotel further from the route than this is most likely the wrong one. */
const MAX_HOTEL_KM = 15;
/** Enough points for a map in the chat. */
const MAP_POINTS = 250;
const PROFILE_POINTS = 120;

export type Search = {
  start: string;
  date: string;
  days: number;
  kmPerDay: number;
  maxAscentPerDay: number;
  finish: "any" | "start" | "train";
};

type Night = { hotel: FoundHotel; precision: Precision; price?: string };
type Planned = {
  trip: Trip;
  /** By day, from 0. */
  nights: Map<number, Night>;
};

async function load(dataDir: string) {
  const root = pathToFileURL(`${dataDir}/`);
  const file = (url: string) => new URL(url.replace(/^\/data\//, ""), root);
  const { version } = JSON.parse(
    await readFile(file("latest.json"), "utf8"),
  ) as { version: string };
  const source = new TiledNetworkSource(
    async (url) => JSON.parse(await readFile(file(url), "utf8")) as unknown,
    `/data/${version}`,
    async (url) => new Uint8Array(await readFile(file(url))),
  );
  return {
    places: placeOptions(await source.search()),
    planners: new Planners(source),
    lodging: new OsmLodging(source),
    routing: await fileRouting(new URL(`${version}/`, root)),
  };
}

const km = (meters: number) => Math.round(meters / 100) / 10;

function thin<T>(items: T[], max: number): T[] {
  const step = Math.max(1, Math.ceil(items.length / max));
  return items.filter((_, i) => i % step === 0 || i === items.length - 1);
}

/** Trips of this chat. They live as long as the server runs. */
export class Planning {
  private data: ReturnType<typeof load> | undefined;
  private trips = new Map<string, Planned>();

  constructor(private dataDir: string) {}

  private ready() {
    this.data ??= load(this.dataDir);
    return this.data;
  }

  private get(tripId: string): Planned {
    const planned = this.trips.get(tripId);
    if (planned) return planned;
    throw new PlanningError(
      `No trip "${tripId}". Trips are gone after a restart. Call suggest_trips again.`,
    );
  }

  /** The index of a day that ends with a night. */
  private night({ trip }: Planned, day: number): number {
    if (trip.stages[day]) return day - 1;
    throw new PlanningError(
      `Day ${day} has no night. The trip has nights after day 1 to ${trip.stages.length - 1}.`,
    );
  }

  async suggest(search: Search) {
    const { places, planners, routing } = await this.ready();
    const [start, ...others] = searchPlaces(places, search.start, 5);
    if (!start) {
      throw new PlanningError(
        `No town or station "${search.start}" in the route data.`,
      );
    }
    const requests = multiRequests({
      start,
      finish: search.finish,
      date: search.date,
      days: search.days,
      time: "09:00",
      backBy: "17:00",
      km: search.kmPerDay,
      ascent: search.maxAscentPerDay,
      budget: "any",
    });
    const ids: string[] = [];
    const limits = new Set<string>();
    for (const request of requests) {
      const planner = await planners.for(request);
      const result = await planner.generate(request, { routing });
      if (!result.ok) {
        limits.add(result.failedLimit);
        continue;
      }
      for (const { trip } of result.proposals) {
        const id = `trip-${this.trips.size + 1}`;
        this.trips.set(id, {
          trip: { ...trip, startDate: search.date, proposed: trip.stages },
          nights: new Map(),
        });
        ids.push(id);
      }
    }
    if (!ids.length) {
      throw new PlanningError(
        `No trip fits. The limit that failed: ${[...limits].join(", ")}.`,
      );
    }
    return {
      start: start.name,
      otherPlacesWithThisName: others.map((p) => p.name),
      trips: ids.map((id) => this.summary(id)),
    };
  }

  /** What Claude reads: numbers, towns and the dates for the hotel search. */
  summary(tripId: string) {
    const { trip, nights } = this.get(tripId);
    const date = (day: number) => addDays(trip.startDate ?? "", day);
    return {
      tripId,
      name: trip.name,
      km: km(trip.stages.reduce((sum, s) => sum + s.stats.distance, 0)),
      days: trip.stages.map((stage, i) => {
        const night = nights.get(i);
        return {
          day: i + 1,
          date: date(i),
          from: stage.start.name,
          to: stage.end.name,
          km: km(stage.stats.distance),
          ascentM: Math.round(stage.stats.ascent),
          pavedPercent: Math.round(stage.stats.surface.paved * 100),
          ...(i < trip.stages.length - 1 && {
            night: {
              town: stage.end.name,
              latitude: stage.end.coord[1],
              longitude: stage.end.coord[0],
              checkin: date(i),
              checkout: date(i + 1),
              hotel: night
                ? {
                    name: night.hotel.name,
                    price: night.price,
                    position: night.precision,
                  }
                : null,
            },
          }),
        };
      }),
    };
  }

  /** What the map in the chat draws. */
  view(tripId: string): TripView {
    const { trip, nights } = this.get(tripId);
    return {
      name: trip.name,
      days: trip.stages.map((stage, i) => {
        const points = routePoints(stage.legs);
        const night = nights.get(i);
        return {
          date: addDays(trip.startDate ?? "", i),
          from: stage.start.name,
          to: stage.end.name,
          start: stage.start.coord,
          end: stage.end.coord,
          km: stage.stats.distance / 1000,
          ascent: stage.stats.ascent,
          line: thin(points, MAP_POINTS).map((p): LonLat => [
            Number(p.coord[0].toFixed(5)),
            Number(p.coord[1].toFixed(5)),
          ]),
          profile: thin(points, PROFILE_POINTS).map((p): [number, number] => [
            Number(p.km.toFixed(2)),
            Math.round(p.ele),
          ]),
          ...(night && {
            hotel: {
              name: night.hotel.name,
              price: night.price,
              url: night.hotel.url,
              approximate: night.precision === "town",
            },
          }),
        };
      }),
    };
  }

  /** Other towns where a day can end, with the length of both days. */
  async otherStops(tripId: string, day: number) {
    const { routing } = await this.ready();
    const planned = this.get(tripId);
    const index = this.night(planned, day);
    const towns = planned.trip.stages[index]?.end.alternatives ?? [];
    return Promise.all(
      towns.map(async (place) => {
        const stage = await routedStageIfEnding(
          planned.trip,
          index,
          place,
          (points) => routing.route(points, { profile: "touring" }),
        );
        return {
          town: place.name,
          kmThisDay: km(stage.distance),
          ascentMThisDay: Math.round(stage.ascent),
          kmNextDay: km(stage.nextDistance ?? 0),
        };
      }),
    );
  }

  private async locate(
    planned: Planned,
    index: number,
    hotel: FoundHotel,
  ): Promise<{ town: string; coord: LonLat; precision: Precision }> {
    const { places, lodging } = await this.ready();
    const end = planned.trip.stages[index]?.end;
    if (!end) throw new PlanningError("This day has no end.");
    const near = (place: Place) => ({
      place,
      km: kmToLine(
        place.coord,
        planned.trip.stages.slice(index, index + 2).flatMap(stageLine),
      ),
    });
    // Many towns share a name. The one at the route is meant.
    const town = hotel.town
      ? [end, ...end.alternatives, ...searchPlaces(places, hotel.town, 20)]
          .filter((p) => p.name.toLowerCase() === hotel.town?.toLowerCase())
          .map(near)
          .sort((a, b) => a.km - b.km)[0]?.place
      : end;
    if (hotel.latitude !== undefined && hotel.longitude !== undefined) {
      const coord: LonLat = [hotel.longitude, hotel.latitude];
      const towns = places.filter((p) => p.kind === "town");
      return {
        town: hotel.town ?? nearestPlace(towns, coord)?.name ?? end.name,
        coord,
        precision: "exact",
      };
    }
    if (!town) {
      throw new PlanningError(
        `No town "${hotel.town}" in the route data. Pass latitude and longitude, or a town from other_stops.`,
      );
    }
    const known = await lodging.hotelsNear(town.coord, { limit: Infinity });
    const match = sameHotel(known, hotel.name, town.name);
    return {
      town: town.name,
      coord: match?.coord ?? town.coord,
      precision: match ? "map" : "town",
    };
  }

  /** Ends a day at the hotel and routes this and the next day again. */
  async useHotel(
    tripId: string,
    day: number,
    hotel: FoundHotel,
    price?: string,
  ) {
    const { routing } = await this.ready();
    const planned = this.get(tripId);
    const index = this.night(planned, day);
    const { town, coord, precision } = await this.locate(planned, index, hotel);
    const off = kmToLine(
      coord,
      planned.trip.stages.slice(index, index + 2).flatMap(stageLine),
    );
    if (off > MAX_HOTEL_KM) {
      throw new PlanningError(
        `${hotel.name} is ${Math.round(off)} km from the route, more than ${MAX_HOTEL_KM} km. Nothing changed.`,
      );
    }
    const before = this.summary(tripId);
    const trip = await moveStop(
      planned.trip,
      index,
      { name: town, kind: "hotel", coord },
      {
        route: (points) => routing.route(points, { profile: "touring" }),
        nearestHotel: async () => ({
          osmId: `booking:${hotel.name}`,
          name: hotel.name,
          coord,
          ...(hotel.url && { website: hotel.url }),
        }),
      },
    );
    const nights = new Map(planned.nights).set(index, {
      hotel,
      precision,
      ...(price && { price }),
    });
    this.trips.set(tripId, { trip, nights });
    return { before, after: this.summary(tripId), precision };
  }
}
