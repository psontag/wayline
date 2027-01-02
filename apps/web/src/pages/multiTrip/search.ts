import { IsoDate, Place, TimeOfDay } from "@wayline/domain";
import { budgets, finishes } from "@wayline/trips";
import { z } from "zod";

const MultiTripSearch = z.object({
  /** Default: home. */
  start: Place.optional().catch(undefined),
  /** First day. Default: the driest days ahead. */
  date: IsoDate.optional().catch(undefined),
  days: z.number().int().min(2).max(14).optional().catch(undefined),
  finish: z.enum(finishes).optional().catch(undefined),
  /** With finish "place". */
  end: Place.optional().catch(undefined),
  /** Per day. */
  km: z.number().min(20).max(250).optional().catch(undefined),
  ascent: z.number().min(100).max(5000).optional().catch(undefined),
  time: TimeOfDay.optional().catch(undefined),
  backBy: TimeOfDay.optional().catch(undefined),
  budget: z.enum(budgets).optional().catch(undefined),
  /** Show the trips. */
  trips: z.boolean().optional().catch(undefined),
  /** Selected proposal id. */
  selected: z.string().optional().catch(undefined),
});
export type MultiTripSearch = z.infer<typeof MultiTripSearch>;

/** Search params of /multi. */
export function validateMultiTripSearch(
  search: Record<string, unknown>,
): MultiTripSearch {
  return MultiTripSearch.parse(search);
}
