import { type Leg, type LonLat, WaylineError } from "@wayline/domain";
import type { RouteOptions, RoutingProvider } from "@wayline/providers";
import { type Remote, wrap } from "comlink";
import type { Answer, RoutingApi } from "./routingApi";

function connectWorker(): Remote<RoutingApi> {
  return wrap<RoutingApi>(
    new Worker(new URL("./routing.worker.ts", import.meta.url), {
      type: "module",
    }),
  );
}

function valueOf<T>(answer: Answer<T>): T {
  if ("value" in answer) return answer.value;
  throw new WaylineError(answer.code, answer.message);
}

/**
 * LocalRouting in a Web Worker. One edit can take seconds of routing, and
 * the page has to stay smooth meanwhile. Tests connect one in-process.
 */
export class WorkerRouting implements RoutingProvider {
  private worker?: Remote<RoutingApi>;
  private lastId = 0;

  constructor(private connect: () => Remote<RoutingApi> = connectWorker) {}

  private get api() {
    return (this.worker ??= this.connect());
  }

  /** Nearest point on a bikeable way within maxKm, or undefined. */
  async snap(point: LonLat, maxKm: number): Promise<LonLat | undefined> {
    return valueOf(await this.api.snap(point, maxKm));
  }

  async route(
    points: LonLat[],
    { profile, signal }: RouteOptions,
  ): Promise<Leg[]> {
    if (signal?.aborted) throw new Error("Aborted");
    const id = ++this.lastId;
    const abort = () => void this.api.abort(id);
    const events = signal instanceof AbortSignal ? signal : undefined;
    events?.addEventListener("abort", abort);
    try {
      return valueOf(await this.api.route(id, points, profile));
    } finally {
      events?.removeEventListener("abort", abort);
    }
  }
}
