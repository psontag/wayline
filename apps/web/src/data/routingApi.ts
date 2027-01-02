import {
  type ErrorCode,
  type Leg,
  type LonLat,
  type Profile,
  WaylineError,
} from "@wayline/domain";
import type { LocalRouting } from "./LocalRouting";

// A WaylineError loses its code on the way out of a worker.
export type Answer<T> = { value: T } | { code: ErrorCode; message: string };

/** What the routing worker exposes. */
export type RoutingApi = {
  /** The id is for abort. */
  route(id: number, points: LonLat[], profile: Profile): Promise<Answer<Leg[]>>;
  snap(point: LonLat, maxKm: number): Promise<Answer<LonLat | undefined>>;
  abort(id: number): void;
};

async function answer<T>(work: Promise<T>): Promise<Answer<T>> {
  try {
    return { value: await work };
  } catch (error) {
    if (!(error instanceof WaylineError)) throw error;
    return { code: error.code, message: error.message };
  }
}

export function createRoutingApi(
  routing: Pick<LocalRouting, "route" | "snap">,
): RoutingApi {
  const running = new Map<number, { aborted: boolean }>();
  return {
    async route(id, points, profile) {
      const signal = { aborted: false };
      running.set(id, signal);
      try {
        return await answer(routing.route(points, { profile, signal }));
      } finally {
        running.delete(id);
      }
    },
    snap: (point, maxKm) => answer(routing.snap(point, maxKm)),
    abort(id) {
      const signal = running.get(id);
      if (signal) signal.aborted = true;
    },
  };
}
