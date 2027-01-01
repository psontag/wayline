import { IsoDate, Place, TimeOfDay } from "@wayline/domain";
import { z } from "zod";
import { directions } from "../proposals/direction";
import { trainChoices } from "./dayTrip";

const DayTripSearch = z.object({
  /** Default: tomorrow. */
  date: IsoDate.optional().catch(undefined),
  /** Time to leave. */
  time: TimeOfDay.optional().catch(undefined),
  km: z.number().min(20).max(250).optional().catch(undefined),
  train: z.enum(trainChoices).optional().catch(undefined),
  ascent: z.number().min(100).max(5000).optional().catch(undefined),
  /** False: don't plan with the wind. */
  wind: z.boolean().optional().catch(undefined),
  /** Default: home. */
  start: Place.optional().catch(undefined),
  /** Default: anywhere. */
  end: Place.optional().catch(undefined),
  /** Default: any direction. */
  toward: z.enum(directions).optional().catch(undefined),
  /** Selected proposal id. */
  selected: z.string().optional().catch(undefined),
});
export type DayTripSearch = z.infer<typeof DayTripSearch>;

/** Search params of /day. */
export function validateDayTripSearch(
  search: Record<string, unknown>,
): DayTripSearch {
  return DayTripSearch.parse(search);
}
