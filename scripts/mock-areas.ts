// Adds made-up areas and train times from Bamberg, and the stations along the
// signed routes, to the mock data. Explore needs them.
// Run: node scripts/mock-areas.ts
/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";

// The codec is CommonJS, so Node can't load it through packages/domain.
const { decode, encode } = createRequire(
  new URL("../packages/domain/package.json", import.meta.url),
)("@googlemaps/polyline-codec") as {
  decode: (line: string, precision: number) => Coord[];
  encode: (points: Coord[], precision: number) => string;
};
const flip = ([a, b]: Coord): Coord => [b, a];
const decodeLine = (line: string) => decode(line, 5).map(flip);
const encodeLine = (points: Coord[]) => encode(points.map(flip), 5);
/** Close enough over a few km. */
const distanceKm = (a: Coord, b: Coord) =>
  Math.hypot(
    (a[0] - b[0]) * 111.2 * Math.cos((a[1] * Math.PI) / 180),
    (a[1] - b[1]) * 111.2,
  );

const dir = new URL(
  "../apps/web/public/data/mock/oberfranken/",
  import.meta.url,
);
type Coord = [number, number];
type Edge = {
  from: number;
  to: number;
  lengthKm: number;
  network: string;
  routes: string[];
  ascent: number;
  geometry: string;
};
const read = (name: string) =>
  JSON.parse(readFileSync(new URL(name, dir), "utf8"));
const write = (name: string, data: unknown) =>
  writeFileSync(new URL(name, dir), JSON.stringify(data));

const manifest = read("manifest.json");
const { version } = manifest;
const stations = (
  read("places.json").stations as {
    id: string;
    name: string;
    lon: number;
    lat: number;
  }[]
).map((s) => ({ id: s.id, name: s.name, coord: [s.lon, s.lat] as Coord }));

/** Shares of forest, nature, water, vineyards and built-up land, then m climbed per km. */
type Riding = [number, number, number, number, number, number];
const boxes: [string, string, [number, number, number, number], Riding][] = [
  [
    "M01",
    "Coburger Land",
    [10.45, 50.1, 11.15, 50.52],
    [0.4, 0.03, 0.13, 0, 0.2, 12],
  ],
  [
    "M02",
    "Steigerwald",
    [10.45, 49.59, 11.0, 50.1],
    [0.35, 0.5, 0.13, 0.06, 0.15, 11],
  ],
  [
    "M03",
    "Fränkische Schweiz",
    [11.0, 49.59, 11.65, 50.1],
    [0.55, 0.7, 0.1, 0, 0.15, 17],
  ],
  [
    "M04",
    "Frankenwald",
    [11.15, 50.1, 11.75, 50.52],
    [0.6, 0.9, 0.3, 0, 0.1, 18],
  ],
  [
    "M05",
    "Fichtelgebirge",
    [11.65, 49.59, 12.26, 50.1],
    [0.6, 0.8, 0.15, 0, 0.1, 17],
  ],
  [
    "M06",
    "Hofer Land",
    [11.75, 50.1, 12.26, 50.52],
    [0.3, 0.05, 0.15, 0, 0.5, 13],
  ],
];
const inside = ([x, y]: Coord, [w, s, e, n]: number[]) =>
  x >= w! && x < e! && y >= s! && y < n!;

// The longest way along each signed route.
const edges = read("network.json").edges as Edge[];
const byRoute = new Map<string, Edge[]>();
for (const e of edges) {
  for (const name of e.routes) {
    byRoute.set(name, [...(byRoute.get(name) ?? []), e]);
  }
}
type Way = { km: number; path: { edge: Edge; back: boolean }[] };
function farthest(edges: Edge[], from: number): [number, Way] {
  const ways = new Map<number, Way>([[from, { km: 0, path: [] }]]);
  const open = new Set([from]);
  while (open.size) {
    const at = [...open].reduce((a, b) =>
      ways.get(a)!.km <= ways.get(b)!.km ? a : b,
    );
    open.delete(at);
    const way = ways.get(at)!;
    for (const edge of edges) {
      if (edge.from !== at && edge.to !== at) continue;
      const back = edge.to === at;
      const next = back ? edge.from : edge.to;
      const km = way.km + edge.lengthKm;
      if (km >= (ways.get(next)?.km ?? Infinity)) continue;
      ways.set(next, { km, path: [...way.path, { edge, back }] });
      open.add(next);
    }
  }
  return [...ways].reduce((a, b) => (b[1].km > a[1].km ? b : a));
}
const routes = [...byRoute].flatMap(([name, edges]) => {
  const [end] = farthest(edges, edges[0]!.from);
  const [, way] = farthest(edges, end);
  if (way.km < 50) return [];
  const line = way.path.flatMap(({ edge, back }) => {
    const coords = decodeLine(edge.geometry);
    return back ? coords.reverse() : coords;
  });
  const near = new Map<string, { km: number; off: number }>();
  let km = 0;
  line.forEach((c, i) => {
    if (i) km += distanceKm(line[i - 1]!, c);
    for (const s of stations) {
      const off = distanceKm(s.coord, c);
      if (off <= 2 && off < (near.get(s.id)?.off ?? Infinity)) {
        near.set(s.id, { km, off });
      }
    }
  });
  const lons = line.map((c) => c[0]);
  const lats = line.map((c) => c[1]);
  return {
    name,
    network: edges[0]!.network,
    parts: [
      {
        lengthKm: Math.round(km * 10) / 10,
        ascent: way.path.reduce((sum, p) => sum + p.edge.ascent, 0),
        bbox: [
          Math.min(...lons),
          Math.min(...lats),
          Math.max(...lons),
          Math.max(...lats),
        ],
        line: encodeLine(line),
        stations: [...near]
          .map(([id, s]) => [id, Math.round(s.km * 10) / 10] as const)
          .sort((a, b) => a[1] - b[1]),
      },
    ],
  };
});
write("route-stations.json", { version, routes });

write("areas.json", {
  version,
  attribution: "",
  areas: boxes.map(([id, name, bbox, riding]) => {
    const [w, s, e, n] = bbox;
    const [forest, nature, water, vineyard, urban, climb] = riding;
    return {
      id,
      name,
      officialName: name,
      label: [(w + e) / 2, (s + n) / 2],
      bbox,
      outline: [
        [
          encodeLine([
            [w, s],
            [e, s],
            [e, n],
            [w, n],
          ]),
        ],
      ],
      stations: stations.filter((s) => inside(s.coord, bbox)).map((s) => s.id),
      routes: [],
      riding: {
        km: 500,
        nature,
        forest,
        water,
        vineyard,
        urban,
        paved: 0.8,
        climb,
        hotels: 50,
      },
    };
  }),
});

const home = stations.find((s) => s.name === "Bamberg")!;
const times = Object.fromEntries(
  stations
    .filter((s) => s !== home)
    .map((s) => {
      const direct = Math.round(8 + distanceKm(home.coord, s.coord) * 1.1);
      return [s.id, [direct, direct, direct, direct, direct, direct, 0]];
    }),
);
const days = { weekday: times, saturday: times, sunday: times };
write("reach/bamberg.json", {
  version,
  home: { id: home.id, name: home.name },
  attribution: "",
  dates: {
    weekday: "2026-10-20",
    saturday: "2026-10-24",
    sunday: "2026-10-25",
  },
  windows: { out: [420, 900], back: [900, 1320] },
  format: "",
  out: days,
  back: days,
});

write("manifest.json", {
  ...manifest,
  files: {
    ...manifest.files,
    reach: [{ station: home.id, name: home.name, path: "reach/bamberg.json" }],
    routeStations: "route-stations.json",
    areas: "areas.json",
  },
});
