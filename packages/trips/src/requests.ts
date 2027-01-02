import {
  dayShares,
  GenerateRequest,
  type HotelBudget,
  type Place,
} from "@wayline/domain";
import { type Direction, headingOf } from "./direction";

/** any: loops and rides with a train one way. */
export const trainChoices = ["none", "oneWay", "any"] as const;
export type TrainChoice = (typeof trainChoices)[number];

/** Where the trip ends. any: at the start or at a station with a train home. */
export const finishes = ["any", "start", "train", "place"] as const;
export type Finish = (typeof finishes)[number];

export const budgets = ["low", "mid", "high", "any"] as const;
export type Budget = (typeof budgets)[number];

/** With "any", proposals per search: a few of each. */
const DAY_MIX = { oneWay: 3, loop: 2 };
const MULTI_MIX = 3;

/**
 * The searches for a day trip. Rides with a train first, then loops. With an
 * end, only rides there.
 */
export function dayRequests(trip: {
  start: Place;
  end?: Place | undefined;
  date: string;
  time: string;
  km: number;
  ascent: number;
  train: TrainChoice;
  wind: boolean;
  /** Counts only without an end. */
  toward?: Direction | undefined;
}): GenerateRequest[] {
  const train = trip.end ? "oneWay" : trip.train;
  const any = train === "any";
  const request = (kind: "one-way" | "day-loop", max: number) =>
    GenerateRequest.parse({
      kind,
      startStation: trip.start,
      endStation: trip.end,
      days: 1,
      kmPerDay: trip.km,
      maxAscentPerDay: trip.ascent,
      startDate: trip.date,
      startTime: trip.time,
      withWind: trip.wind,
      ...(trip.toward && !trip.end && { heading: headingOf(trip.toward) }),
      ...(any && { maxProposals: max }),
    });
  return [
    ...(train !== "none" ? [request("one-way", DAY_MIX.oneWay)] : []),
    ...(train !== "oneWay" ? [request("day-loop", DAY_MIX.loop)] : []),
  ];
}

/** The searches for a trip over several days. Loops first. */
export function multiRequests(trip: {
  start: Place;
  end?: Place | undefined;
  finish: Finish;
  date: string;
  days: number;
  time: string;
  backBy: string;
  km: number;
  ascent: number;
  budget: Budget;
}): GenerateRequest[] {
  const any = trip.finish === "any";
  const budget: HotelBudget | undefined =
    trip.budget === "any" ? undefined : trip.budget;
  const request = (kind: "multi-day-loop" | "one-way") =>
    GenerateRequest.parse({
      kind,
      startStation: trip.start,
      endStation: trip.finish === "place" ? trip.end : undefined,
      days: trip.days,
      kmPerDay: trip.km,
      maxAscentPerDay: trip.ascent,
      hotelBudget: budget,
      startDate: trip.date,
      startTime: trip.time,
      backBy: trip.backBy,
      dayShares: dayShares(trip.days, trip.time, trip.backBy),
      ...(any && { maxProposals: MULTI_MIX }),
    });
  return [
    ...(any || trip.finish === "start" ? [request("multi-day-loop")] : []),
    ...(trip.finish !== "start" ? [request("one-way")] : []),
  ];
}
