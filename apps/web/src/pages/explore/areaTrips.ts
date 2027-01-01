import {
  type BBox,
  distanceKm,
  type GenerateRequest,
  type Place,
} from "@wayline/domain";
import { dayRequests } from "../dayTrip/dayTrip";
import { type Budget, multiRequests } from "../multiTrip/multiTrip";
import type { Stretch } from "../newTrip/routeShelf";

/** Where a trip in an area ends. any: loops, and trips with a train home. */
export const areaFinishes = ["any", "start", "train"] as const;
export type AreaFinish = (typeof areaFinishes)[number];

export type ExploreTrip = {
  finish: AreaFinish;
  date: string;
  days: number;
  time: string;
  backBy: string;
  km: number;
  ascent: number;
  budget: Budget;
};

const dayTrain = { any: "any", start: "none", train: "oneWay" } as const;

/** Starts tried for any station: fewer with any finish, as it runs twice. */
const STARTS = { one: 3, both: 2 };

/** Starts closer than this give nearly the same trips. */
const MIN_START_GAP_KM = 15;

/** Room around the area, so routes along its border still fit. */
const MARGIN_KM = 10;

/**
 * The searches for an area: from the picked start, or from the fastest
 * stations spread over the area. Routes stay near the area.
 */
export function areaRequests(
  trip: ExploreTrip,
  stations: Place[],
  picked: Place | undefined,
  bbox: BBox,
): GenerateRequest[] {
  const starts = picked
    ? [picked]
    : spreadStarts(stations, trip.finish === "any" ? STARTS.both : STARTS.one);
  return starts
    .flatMap((start) =>
      trip.days === 1
        ? dayRequests({
            ...trip,
            start,
            train: dayTrain[trip.finish],
            wind: true,
          })
        : multiRequests({ ...trip, start }),
    )
    .map((request) => ({ ...request, region: areaRegion(bbox, request) }));
}

/** The search for a stretch of a signed route. */
export function routeRequest(
  trip: ExploreTrip,
  route: string,
  stretch: Stretch,
): GenerateRequest | undefined {
  const ends = { start: stretch.from.place, end: stretch.to.place };
  const [request] =
    trip.days === 1
      ? dayRequests({ ...trip, ...ends, train: "oneWay", wind: true })
      : multiRequests({ ...trip, ...ends, finish: "place" });
  return request && { ...request, route };
}

/**
 * Up to count stations in list order, skipping ones close to a station
 * already taken. Falls back to close ones when too few are far apart.
 */
export function spreadStarts(stations: Place[], count: number): Place[] {
  const taken: Place[] = [];
  for (const s of stations) {
    if (taken.length >= count) break;
    if (taken.every((t) => distanceKm(t.coord, s.coord) >= MIN_START_GAP_KM)) {
      taken.push(s);
    }
  }
  for (const s of stations) {
    if (taken.length >= count) break;
    if (!taken.includes(s)) taken.push(s);
  }
  return taken;
}

/**
 * The area's bbox, grown so the trip fits: a loop of L km needs about
 * L / 3 across, a one way trip without an end about 0.6 L.
 */
export function areaRegion(bbox: BBox, request: GenerateRequest): BBox {
  const [w, s, e, n] = bbox;
  const totalKm = request.days * request.kmPerDay;
  const span = request.kind === "one-way" ? totalKm * 0.6 : totalKm / 3;
  const kmPerLat = 111.2;
  const kmPerLon = kmPerLat * Math.cos((((s + n) / 2) * Math.PI) / 180);
  const grow = (sideKm: number) =>
    Math.max(MARGIN_KM, (span - sideKm) / 2 + MARGIN_KM);
  const dLon = grow((e - w) * kmPerLon) / kmPerLon;
  const dLat = grow((n - s) * kmPerLat) / kmPerLat;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return [round(w - dLon), round(s - dLat), round(e + dLon), round(n + dLat)];
}
