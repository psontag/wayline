import {
  addDays,
  distanceKm,
  GenerateRequest,
  type Leg,
  type LonLat,
  outAndBackTitle,
  type Place,
  ridingHours,
  routePoints,
  type Stage,
  statsFromLegs,
  Trip,
  TRIP_SCHEMA_VERSION,
} from "@wayline/domain";
import {
  dayRequests,
  moveStop,
  multiRequests,
  nearestPlace,
  routedStageIfEnding,
  searchPlaces,
  stageLine,
} from "@wayline/trips";
import type { PlanningData } from "./data";
import { pickPlace, searchDestinations } from "./destination";
import { type FoundHotel, kmToLine, type Precision, sameHotel } from "./hotel";
import { type Outlook, outlook } from "./outlook";
import { joinLegs, pairRides } from "./rides";
import type { TripView } from "./view/types";

/** Says what went wrong in words Claude can pass on. */
export class PlanningError extends Error {}

/** A hotel further from the route than this is most likely the wrong one. */
const MAX_HOTEL_KM = 15;
/** Enough points for a map in the chat. */
const MAP_POINTS = 250;
const PROFILE_POINTS = 120;
/** Straight km to a destination. There and back is a very long day then. */
const MAX_RIDE_KM = 120;
/** Ways to search up to this much longer than the straight line. */
const RIDE_FACTOR = 1.5;
const MAX_RIDES = 3;
/** A town this close to the route is on the way. */
const VIA_KM = 1;
const MAX_VIA = 4;

export type Search = {
  start: string;
  end?: string | undefined;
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
  /** One day there and back: two stages, no night. */
  thereAndBack?: { twiceKm: number };
  /** Station for the trains. Without it, the start. */
  home?: string;
};

const km = (meters: number) => Math.round(meters / 100) / 10;

function thin<T>(items: T[], max: number): T[] {
  const step = Math.max(1, Math.ceil(items.length / max));
  return items.filter((_, i) => i % step === 0 || i === items.length - 1);
}

/** Trips of this chat. They live as long as the server runs. */
export class Planning {
  private data: Promise<PlanningData> | undefined;
  private trips = new Map<string, Planned>();

  constructor(
    private load: () => Promise<PlanningData>,
    private now = () => new Date(),
  ) {}

  private ready() {
    this.data ??= this.load();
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
  private night({ trip, thereAndBack }: Planned, day: number): number {
    if (thereAndBack || trip.stages.length === 1) {
      throw new PlanningError("A one-day ride has no nights.");
    }
    if (trip.stages[day]) return day - 1;
    throw new PlanningError(
      `Day ${day} has no night. The trip has nights after day 1 to ${trip.stages.length - 1}.`,
    );
  }

  private add(planned: Planned): string {
    const id = `trip-${this.trips.size + 1}`;
    this.trips.set(id, planned);
    return id;
  }

  /** Towns and stations by name, best match first. */
  private async towns(name: string): Promise<[Place, ...Place[]]> {
    const { places } = await this.ready();
    const [first, ...others] = searchPlaces(places, name, 5);
    if (first) return [first, ...others];
    throw new PlanningError(`No town or station "${name}" in the route data.`);
  }

  async suggest(search: Search) {
    const { planners, routing } = await this.ready();
    const [start, ...others] = await this.towns(search.start);
    const end = search.end ? (await this.towns(search.end))[0] : undefined;
    const common = {
      start,
      end,
      date: search.date,
      time: "09:00",
      km: search.kmPerDay,
      ascent: search.maxAscentPerDay,
    };
    const requests =
      search.days === 1
        ? dayRequests({
            ...common,
            train: { any: "any", start: "none", train: "oneWay" }[
              search.finish
            ] as "any" | "none" | "oneWay",
            wind: false,
          })
        : multiRequests({
            ...common,
            finish: end ? "place" : search.finish,
            days: search.days,
            backBy: "17:00",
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
        ids.push(
          this.add({
            trip: { ...trip, startDate: search.date, proposed: trip.stages },
            nights: new Map(),
          }),
        );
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
      trips: await Promise.all(ids.map((id) => this.summary(id))),
    };
  }

  /** A town of the route data, or any other place, e.g. a summit. */
  private async destination(
    name: string,
    start: Place,
  ): Promise<{ to: Place; area?: string }> {
    const { places } = await this.ready();
    const wanted = name.trim().toLowerCase();
    const [town] = searchPlaces(places, name, 20)
      .filter((p) => p.name.toLowerCase() === wanted)
      .sort(
        (a, b) =>
          distanceKm(a.coord, start.coord) - distanceKm(b.coord, start.coord),
      );
    if (town) return { to: town };
    const found = await searchDestinations(name).catch((error: unknown) => {
      console.error(error);
      throw new PlanningError(
        "The place search does not answer. Towns still work.",
      );
    });
    const place = pickPlace(found, start.coord);
    if (!place) throw new PlanningError(`No place "${name}" found.`);
    return {
      to: { name: place.name, kind: "custom", coord: place.coord },
      area: place.area,
    };
  }

  /** Ways from one place to another: the router's own and the planner's. */
  private async ways(from: Place, to: Place): Promise<Leg[][]> {
    const { planners, routing } = await this.ready();
    const direct = await routing
      .route([from.coord, to.coord], { profile: "touring" })
      .catch(() => undefined);
    const request = GenerateRequest.parse({
      kind: "one-way",
      startStation: from,
      endStation: to,
      exactEnds: true,
      days: 1,
      kmPerDay: Math.max(20, RIDE_FACTOR * distanceKm(from.coord, to.coord)),
      // The destination sets the climb, not a limit.
      maxAscentPerDay: 5000,
    });
    const planner = await planners.for(request);
    const result = await planner.generate(request, { routing });
    return [
      ...(direct ? [direct] : []),
      ...(result.ok
        ? result.proposals.map((p) => p.trip.stages.flatMap((s) => s.legs))
        : []),
    ];
  }

  /** One day to a place and back to the start. */
  async rideTo(search: {
    start: string;
    destination: string;
    date?: string | undefined;
  }) {
    const [start, ...others] = await this.towns(search.start);
    const { to, area } = await this.destination(search.destination, start);
    const straight = distanceKm(start.coord, to.coord);
    if (straight > MAX_RIDE_KM) {
      throw new PlanningError(
        `${to.name} is ${Math.round(straight)} km from ${start.name} in a straight line, too far to ride there and back in one day.`,
      );
    }
    const outs = await this.ways(start, to);
    const backs = await this.ways(to, start);
    const rides = pairRides(outs, backs, MAX_RIDES);
    if (!rides.length) {
      throw new PlanningError(`No bike route to ${to.name} found.`);
    }
    const stage = (
      from: Place,
      end: Place,
      legs: Leg[],
      id: string,
    ): Stage => ({
      id,
      start: from,
      end: { ...end, locked: true, alternatives: [] },
      via: [],
      legs,
      stats: statsFromLegs(legs),
    });
    const now = new Date().toISOString();
    return {
      start: start.name,
      otherPlacesWithThisName: others.map((p) => p.name),
      destination: {
        name: to.name,
        area,
        latitude: to.coord[1],
        longitude: to.coord[0],
      },
      trips: await Promise.all(
        rides.map(({ out, back, twiceKm }) =>
          this.summary(
            this.add({
              trip: Trip.parse({
                schemaVersion: TRIP_SCHEMA_VERSION,
                id: crypto.randomUUID(),
                name: outAndBackTitle(start.name, to.name),
                owner: "",
                createdAt: now,
                updatedAt: now,
                kind: "day-loop",
                startDate: search.date,
                settings: {
                  profile: "touring",
                  kmPerDay: RIDE_FACTOR * 2 * Math.max(straight, 1),
                  maxAscentPerDay: 5000,
                },
                stages: [
                  stage(start, to, out, "out"),
                  stage(to, start, back, "back"),
                ],
              }),
              nights: new Map(),
              thereAndBack: { twiceKm },
            }),
          ),
        ),
      ),
    };
  }

  /** The biggest towns along a stage, in riding order. */
  private via(stage: Stage, places: Place[]): string[] {
    const line = stageLine(stage);
    const sampled = thin(line, MAP_POINTS);
    const lons = line.map((p) => p[0]);
    const lats = line.map((p) => p[1]);
    const box = [
      Math.min(...lons),
      Math.min(...lats),
      Math.max(...lons),
      Math.max(...lats),
    ] as const;
    return places
      .filter(
        ({ kind, name, coord: [lon, lat] }) =>
          kind === "town" &&
          name !== stage.start.name &&
          name !== stage.end.name &&
          lon >= box[0] &&
          lat >= box[1] &&
          lon <= box[2] &&
          lat <= box[3],
      )
      .filter((p) => kmToLine(p.coord, sampled) <= VIA_KM)
      .slice(0, MAX_VIA)
      .map((p) => ({
        name: p.name,
        at: sampled.reduce(
          (best, q, i) =>
            distanceKm(q, p.coord) < distanceKm(sampled[best] ?? q, p.coord)
              ? i
              : best,
          0,
        ),
      }))
      .sort((a, b) => a.at - b.at)
      .map((p) => p.name);
  }

  /** What Claude reads: numbers, towns and the dates for the hotel search. */
  async summary(tripId: string) {
    const { places } = await this.ready();
    const { trip, nights, thereAndBack } = this.get(tripId);
    const date = (day: number) =>
      trip.startDate && addDays(trip.startDate, day);
    const total = {
      distance: trip.stages.reduce((sum, s) => sum + s.stats.distance, 0),
      ascent: trip.stages.reduce((sum, s) => sum + s.stats.ascent, 0),
    };
    const common = {
      tripId,
      name: trip.name,
      km: km(total.distance),
      ascentM: Math.round(total.ascent),
      ridingHoursWithoutBreaks:
        Math.round(ridingHours(total, trip.settings.avgSpeed) * 10) / 10,
    };
    if (thereAndBack) {
      return {
        ...common,
        date: date(0),
        kmOnTheSameRoad: Math.round(thereAndBack.twiceKm),
        ways: trip.stages.map((stage) => ({
          from: stage.start.name,
          to: stage.end.name,
          via: this.via(stage, places),
          km: km(stage.stats.distance),
          ascentM: Math.round(stage.stats.ascent),
          pavedPercent: Math.round(stage.stats.surface.paved * 100),
        })),
      };
    }
    return {
      ...common,
      days: trip.stages.map((stage, i) => {
        const night = nights.get(i);
        return {
          day: i + 1,
          date: date(i),
          from: stage.start.name,
          to: stage.end.name,
          via: this.via(stage, places),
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

  /** Weather and trains. Looks them up again on each call. */
  async outlook(tripId: string, home?: string): Promise<Outlook> {
    const planned = this.get(tripId);
    if (home) planned.home = home;
    const trip = this.tripToKeep(tripId);
    const [first] = trip.stages;
    const { weather, trains } = await this.ready();
    return outlook(
      trip,
      planned.home ?? first?.start.name ?? "",
      { weather, trains },
      // "2027-05-08 09:30:00" in the time zone of this computer.
      this.now().toLocaleString("sv-SE").slice(0, 16).replace(" ", "T"),
    );
  }

  /** The trip as Wayline keeps it. */
  tripToKeep(tripId: string): Trip {
    const { trip, thereAndBack } = this.get(tripId);
    const [out, back] = trip.stages;
    if (!thereAndBack || !out || !back) return trip;
    // Wayline has one stage per day, with a via between two legs.
    const { name, kind, coord } = out.end;
    const legs = [joinLegs(out.legs), joinLegs(back.legs)];
    const via = [{ name, kind, coord }];
    const stage = { ...out, end: back.end, via, legs };
    return { ...trip, stages: [{ ...stage, stats: statsFromLegs(legs) }] };
  }

  /** What the map in the chat draws. */
  view(tripId: string, { weather, noWeather, trains }: Outlook): TripView {
    const { trip, nights, thereAndBack } = this.get(tripId);
    const [first] = weather;
    return {
      name: trip.name,
      trains: trains.map(({ direction, from, to, url, failed, best }) => ({
        direction,
        from,
        to,
        url,
        ...(failed && { failed }),
        ...(best && { best }),
      })),
      ...(noWeather && { noWeather }),
      ...(thereAndBack && first && { weather: first }),
      thereAndBack: !!thereAndBack,
      days: trip.stages.map((stage, i) => {
        const points = routePoints(stage.legs);
        const night = nights.get(i);
        const day = !thereAndBack && weather[i];
        return {
          date: trip.startDate && addDays(trip.startDate, thereAndBack ? 0 : i),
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
          ...(day && { weather: day }),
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
    const before = await this.summary(tripId);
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
    this.trips.set(tripId, { ...planned, trip, nights });
    return { before, after: await this.summary(tripId), precision };
  }
}
