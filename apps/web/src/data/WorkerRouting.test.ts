import { isErrorCode, type LonLat, WaylineError } from "@wayline/domain";
import { fetchFixture } from "@wayline/router/testing";
import { expose, wrap } from "comlink";
import { afterEach, describe, expect, it } from "vitest";
import { LocalRouting } from "./LocalRouting";
import { createRoutingApi, type RoutingApi } from "./routingApi";
import { WorkerRouting } from "./WorkerRouting";

// The fixture holds two tiles around Marburg.
const marburg: LonLat = [8.7746, 50.819];
const kirchhain: LonLat = [9.0113, 50.8263];

const ports: MessagePort[] = [];
afterEach(() => ports.splice(0).forEach((port) => port.close()));

/** Runs in-process over a MessageChannel, like a worker. */
function workerRouting(
  local: Pick<LocalRouting, "route" | "snap"> = new LocalRouting(
    Promise.resolve("/fixture"),
    fetchFixture as typeof fetch,
  ),
) {
  return new WorkerRouting(() => {
    const { port1, port2 } = new MessageChannel();
    ports.push(port1, port2);
    expose(createRoutingApi(local), port2);
    return wrap<RoutingApi>(port1);
  });
}

describe("WorkerRouting", () => {
  it("routes and snaps", async () => {
    const routing = workerRouting();
    const legs = await routing.route([marburg, kirchhain], {
      profile: "touring",
    });
    expect(legs).toHaveLength(1);
    expect(await routing.snap([8.8, 50.8], 0.5)).toBeDefined();
    expect(await routing.snap([7, 50], 0.5)).toBeUndefined();
  });

  it("stops a search that is running", async () => {
    const routing = workerRouting();
    // Loads the tiles, so the next call spends its time searching.
    await routing.route([marburg, kirchhain], { profile: "touring" });
    const controller = new AbortController();
    const run = routing.route([kirchhain, marburg], {
      profile: "touring",
      signal: controller.signal,
    });
    controller.abort();
    await expect(run).rejects.toThrow(/Aborted/);
  });

  it("keeps the code of an error", async () => {
    const fail = () =>
      Promise.reject(new WaylineError("INTERNAL", "No routing tiles"));
    const routing = workerRouting({ route: fail, snap: fail });
    const error: unknown = await routing
      .route([marburg, kirchhain], { profile: "touring" })
      .catch((e: unknown) => e);
    expect(isErrorCode(error, "INTERNAL")).toBe(true);
  });
});
