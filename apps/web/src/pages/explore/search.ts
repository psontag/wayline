import { IsoDate, Place, TimeOfDay } from "@wayline/domain";
import { z } from "zod";
import { budgets } from "../multiTrip/multiTrip";
import { reachChanges, reachHours } from "../newTrip/reach";
import { areaFinishes } from "./areaTrips";

export const exploreTabs = ["areas", "routes"] as const;
export type ExploreTab = (typeof exploreTabs)[number];

const ExploreSearch = z.object({
  /** First day. Default: the best days. */
  date: IsoDate.optional().catch(undefined),
  days: z.number().int().min(1).max(14).optional().catch(undefined),
  /** Max train time, changes, and false for regional trains only. */
  hours: z.literal(reachHours).optional().catch(undefined),
  changes: z.literal(reachChanges).optional().catch(undefined),
  fast: z.boolean().optional().catch(undefined),
  tab: z.enum(exploreTabs).optional().catch(undefined),
  /** Id of the area to show trips in. */
  area: z.string().optional().catch(undefined),
  /** Name of the selected signed route. */
  route: z.string().optional().catch(undefined),
  /** Show the trips on the stretch of the route. */
  trips: z.boolean().optional().catch(undefined),
  /** Station in the area. Default: any. */
  start: Place.optional().catch(undefined),
  finish: z.enum(areaFinishes).optional().catch(undefined),
  /** Per day. */
  km: z.number().min(20).max(250).optional().catch(undefined),
  ascent: z.number().min(100).max(5000).optional().catch(undefined),
  time: TimeOfDay.optional().catch(undefined),
  backBy: TimeOfDay.optional().catch(undefined),
  budget: z.enum(budgets).optional().catch(undefined),
  /** Selected proposal id. */
  selected: z.string().optional().catch(undefined),
});
export type ExploreSearch = z.infer<typeof ExploreSearch>;

/** Search params of /explore. */
export function validateExploreSearch(
  search: Record<string, unknown>,
): ExploreSearch {
  return ExploreSearch.parse(search);
}
