import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import type { Place } from "@wayline/domain";
import { Planners } from "@wayline/planner";
import {
  type HttpFetch,
  type LodgingProvider,
  OpenMeteoWeather,
  OsmLodging,
  type RoutingProvider,
  TiledNetworkSource,
  type TrainProvider,
  TransitousTrains,
  type WeatherProvider,
} from "@wayline/providers";
import { USER_AGENT } from "./destination";
import { LocalRouting, placeOptions } from "@wayline/trips";

/** Transitous asks every client for a name. */
const fetchNamed: HttpFetch = (url) => fetch(url, { headers: USER_AGENT });

export type PlanningData = {
  places: Place[];
  planners: Planners;
  lodging: LodgingProvider;
  routing: RoutingProvider;
  weather: WeatherProvider;
  trains: TrainProvider;
};

/** The route data of the web app, from its folder. */
export async function loadData(folder: string): Promise<PlanningData> {
  const root = pathToFileURL(`${folder}/`);
  const file = (url: string) => new URL(url.replace(/^\/data\//, ""), root);
  const { version } = JSON.parse(
    await readFile(file("latest.json"), "utf8"),
  ) as { version: string };
  const base = `/data/${version}`;
  const source = new TiledNetworkSource(
    async (url) => JSON.parse(await readFile(file(url), "utf8")) as unknown,
    base,
    async (url) => new Uint8Array(await readFile(file(url))),
  );
  return {
    places: placeOptions(await source.search()),
    planners: new Planners(source),
    lodging: new OsmLodging(source),
    routing: new LocalRouting(Promise.resolve(base), async (url) => {
      const bytes = await readFile(file(String(url))).catch(() => undefined);
      return new Response(bytes, { status: bytes ? 200 : 404 });
    }),
    weather: new OpenMeteoWeather({ fetch: (url) => fetch(url) }),
    trains: new TransitousTrains({ fetch: fetchNamed }),
  };
}
