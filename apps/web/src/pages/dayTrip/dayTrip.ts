import type { TrainChoice } from "@wayline/trips";
import { times } from "../newTrip/choices";

export const kmChoices = [40, 60, 80, 100, 120];
export const ascentChoices = [300, 600, 900, 1200, 1500, 2000];

export const dayDefaults = {
  km: 60,
  train: "none" as TrainChoice,
  ascent: 900,
  wind: true,
};

const DEFAULT_LEAVE = "09:00";
const leaveHours = times(5, 20);

export type Now = { date: string; time: string };

/** Times to leave. Today only from now on, so it can be empty. */
export function leaveTimes(date: string, now: Now): string[] {
  return date === now.date
    ? leaveHours.filter((t) => t >= now.time)
    : leaveHours;
}

/** The time asked for if it is still ahead, else 9:00 or the next one. */
export function leaveAt(
  date: string,
  now: Now,
  asked?: string,
): string | undefined {
  const options = leaveTimes(date, now);
  const fits = (t: string | undefined) => t && options.includes(t);
  return fits(asked) ? asked : fits(DEFAULT_LEAVE) ? DEFAULT_LEAVE : options[0];
}

/** The distances, with another current one in place of the nearest. */
export function kmOptions(current: number, choices = kmChoices): number[] {
  const off = (km: number) => Math.abs(km - current);
  const nearest = choices.reduce((a, b) => (off(b) < off(a) ? b : a));
  return choices.map((km) => (km === nearest ? current : km));
}

/** Sorted choices with the current value, when it is not one of them. */
export function withCurrent(choices: number[], current: number): number[] {
  return choices.includes(current)
    ? choices
    : [...choices, current].sort((a, b) => a - b);
}
