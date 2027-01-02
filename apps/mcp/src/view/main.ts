import { App, applyDocumentTheme } from "@modelcontextprotocol/ext-apps";
import type { ThemeTokens } from "@wayline/ui";
import * as maplibre from "maplibre-gl";
import { liftDarkBaseMap } from "../../../web/src/components/map/darkBaseMap";
import "./style.css";
import { icons } from "./icons";
import type { DayWeather, TrainView, TripView } from "./types";

/** Source of the MapLibre worker, set by build.ts. */
declare const __MAP_WORKER__: string;

const styles = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

const german = navigator.language.startsWith("de");
const words = german
  ? {
      day: "Tag",
      days: "Tage",
      there: "Hin",
      back: "Zurück",
      andBack: "und zurück",
      noHotel: "Noch kein Hotel",
      about: "ungefähre Lage",
      profile: "Höhenprofil",
      dry: "trocken",
      rain: "Regen bis",
      wind: {
        head: "Gegenwind",
        tail: "Rückenwind",
        cross: "Seitenwind",
        calm: "kaum Wind",
      },
      forecastFrom: "Wettervorhersage ab",
      noWeather: "Das Wetter ließ sich nicht laden.",
      trainThere: "Zug hin",
      trainBack: "Zug zurück",
      noTrain: "Kein Zug gefunden",
      noTimetable: "Der Fahrplan antwortet nicht.",
      changes: (n: number) =>
        n === 0 ? "direkt" : n === 1 ? "1 Umstieg" : `${n} Umstiege`,
      reservation: "Fahrrad reservieren",
      open: "In Wayline öffnen",
      notOpened: "Der Link ging nicht auf. Versuch es noch einmal.",
      noMap: "Die Karte lädt hier nicht. Die Strecke stimmt trotzdem.",
    }
  : {
      day: "Day",
      days: "days",
      there: "There",
      back: "Back",
      andBack: "and back",
      noHotel: "No hotel yet",
      about: "rough position",
      profile: "Elevation profile",
      dry: "dry",
      rain: "rain up to",
      wind: {
        head: "headwind",
        tail: "tailwind",
        cross: "crosswind",
        calm: "calm",
      },
      forecastFrom: "Weather forecast from",
      noWeather: "Could not load the weather.",
      trainThere: "Train there",
      trainBack: "Train back",
      noTrain: "No train found",
      noTimetable: "Timetable not available.",
      changes: (n: number) =>
        n === 0 ? "direct" : n === 1 ? "1 change" : `${n} changes`,
      reservation: "Reserve a place for the bike",
      open: "Open in Wayline",
      notOpened: "The link did not open. Try again.",
      noMap: "The map does not load here. The route is still right.",
    };
const locale = german ? "de-DE" : "en-GB";
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat(locale, {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/** The theme tokens by name, e.g. surfaceRaised. */
const themeTokens = new Proxy({} as ThemeTokens, {
  get: (_, name) =>
    token(
      `--color-${String(name).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
    ),
});
const dayColor = (day: number) =>
  token(day % 2 ? "--color-route-4" : "--color-route-1");

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

const SVG = "http://www.w3.org/2000/svg";
function svg(tag: string, attributes: Record<string, string>) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  return node;
}

function icon(name: keyof typeof icons, className: string) {
  const root = svg("svg", {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    class: className,
  });
  root.append(...icons[name].map(([tag, attributes]) => svg(tag, attributes)));
  return root;
}

const shortDate = (day: string) => date.format(new Date(`${day}T00:00Z`));
const clock = (time: string) => time.slice(11);
const rain = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const sign = (value: number) => String(value).replace("-", "−");
// A minus next to a dash is hard to read.
const degrees = ({ min, max }: DayWeather) =>
  min === max
    ? `${sign(max)} °C`
    : `${sign(min)}${min < 0 ? " … " : "–"}${sign(max)} °C`;

function weatherLine(weather: DayWeather) {
  const { wind, windKmh } = weather;
  return element(
    "div",
    "mt-1 flex items-start gap-1.5 text-sm",
    icon(weather.sky, "mt-0.5 size-4 shrink-0"),
    [
      degrees(weather),
      weather.rain
        ? `${words.rain} ${rain.format(weather.rain)} mm/h`
        : words.dry,
      wind === "calm"
        ? words.wind.calm
        : `${words.wind[wind]} ${number.format(windKmh)} km/h`,
    ].join(" · "),
  );
}

function trainLine({ direction, from, to, url, failed, best }: TrainView) {
  const open = element(
    "button",
    "cursor-pointer font-semibold underline",
    "bahn.de",
  );
  open.onclick = () => void app.openLink({ url });
  return element(
    "li",
    "flex gap-3 border-t border-border py-3 text-sm",
    icon("train", "size-4 shrink-0"),
    element(
      "div",
      "min-w-0 grow",
      element(
        "div",
        "font-semibold",
        `${direction === "there" ? words.trainThere : words.trainBack} · ${from} – ${to}`,
      ),
      element(
        "div",
        "flex flex-wrap gap-x-2 text-text-muted",
        best
          ? [
              `${shortDate(best.departure.slice(0, 10))} ${clock(best.departure)}–${clock(best.arrival)}`,
              words.changes(best.changes),
              best.lines.join(", "),
              best.reservation && words.reservation,
            ]
              .filter(Boolean)
              .join(" · ")
          : failed
            ? words.noTimetable
            : words.noTrain,
        open,
      ),
    ),
  );
}

const app = new App({ name: "Wayline", version: "0.0.0" });
let map: maplibre.Map | undefined;
let shown: TripView | undefined;

/** The route without a map, for when the map tiles don't load. */
function sketch(trip: TripView): SVGElement {
  const at = ([lon, lat]: [number, number]): [number, number] => [
    lon * Math.cos((50 * Math.PI) / 180),
    -lat,
  ];
  const points = trip.days.flatMap((d) => d.line.map(at));
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x, Math.max(...ys) - y];
  const pad = Math.max(w, h) * 0.08;
  const root = svg("svg", {
    viewBox: `${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`,
    class: "size-full",
  });
  trip.days.forEach((d, i) => {
    root.append(
      svg("polyline", {
        points: d.line.map((p) => at(p).join()).join(" "),
        fill: "none",
        stroke: dayColor(i),
        "stroke-width": "4",
        "stroke-linejoin": "round",
        "vector-effect": "non-scaling-stroke",
      }),
    );
  });
  return root;
}

function drawMap(trip: TripView, box: HTMLElement) {
  const dark = document.documentElement.dataset.theme === "dark";
  const bounds = new maplibre.LngLatBounds();
  for (const day of trip.days) for (const p of day.line) bounds.extend(p);
  const current = new maplibre.Map({
    container: box,
    style: dark ? styles.dark : styles.light,
    bounds,
    fitBoundsOptions: { padding: 48 },
    attributionControl: { compact: true },
    cooperativeGestures: true,
  });
  map = current;
  current.addControl(new maplibre.NavigationControl({ showCompass: false }));
  let loaded = false;
  const giveUp = () => {
    if (loaded || map !== current) return;
    current.remove();
    map = undefined;
    box.replaceChildren(sketch(trip));
    box.after(element("p", "text-xs text-text-muted", words.noMap));
  };
  const timer = setTimeout(giveUp, 12_000);
  current.on("error", ({ error }) => console.error(error));
  current.on("load", () => {
    loaded = true;
    clearTimeout(timer);
    if (dark) liftDarkBaseMap(current, themeTokens);
    // Open, it covers the route on small screens.
    box
      .querySelector(".maplibregl-compact-show")
      ?.classList.remove("maplibregl-compact-show");
    trip.days.forEach((day, i) => {
      const id = `day-${i}`;
      current.addSource(id, {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: day.line },
        },
      });
      const layout = { "line-join": "round", "line-cap": "round" } as const;
      current.addLayer({
        id: `${id}-casing`,
        type: "line",
        source: id,
        layout,
        paint: {
          "line-color": token("--color-route-outline"),
          "line-width": 6,
        },
      });
      current.addLayer({
        id,
        type: "line",
        source: id,
        layout,
        paint: { "line-color": dayColor(i), "line-width": 4 },
      });
    });
    const pin = (at: [number, number], label: string, title: string) => {
      const node = element(
        "div",
        "grid size-6 place-items-center rounded-full border border-route-casing bg-surface text-xs font-semibold text-text",
        label,
      );
      node.title = title;
      new maplibre.Marker({ element: node }).setLngLat(at).addTo(current);
    };
    const first = trip.days[0];
    if (first) pin(first.start, "•", first.from);
    trip.days.forEach((day, i) => {
      // A ride that ends where it starts has its pin already.
      if (first && String(day.end) === String(first.start)) return;
      pin(day.end, trip.thereAndBack ? "⚑" : String(i + 1), day.to);
    });
    const chip = (
      at: [number, number],
      name: keyof typeof icons,
      label: string,
      title: string,
      anchor: "center" | "top",
    ) => {
      const node = element(
        "div",
        "flex items-center gap-1 rounded-full border border-route-casing bg-surface px-2 py-0.5 text-xs font-semibold text-text",
        icon(name, "size-3.5"),
        label,
      );
      node.title = title;
      const offset: [number, number] = [0, anchor === "top" ? 16 : 0];
      new maplibre.Marker({ element: node, anchor, offset })
        .setLngLat(at)
        .addTo(current);
    };
    for (const weather of [trip.weather, ...trip.days.map((d) => d.weather)]) {
      if (!weather) continue;
      const { at, sky, max } = weather;
      chip(at, sky, `${sign(max)}°`, degrees(weather), "center");
    }
    for (const { direction, best, from, to } of trip.trains) {
      const at = direction === "there" ? first?.start : trip.days.at(-1)?.end;
      if (!best || !at) continue;
      const time = direction === "there" ? best.arrival : best.departure;
      chip(at, "train", clock(time), `${from} – ${to}`, "top");
    }
  });
}

function profile(trip: TripView): SVGElement {
  const heights = trip.days.flatMap((d) => d.profile.map((p) => p[1]));
  const low = Math.min(...heights);
  // Flat trips stay flat.
  const range = Math.max(Math.max(...heights) - low, 100);
  const total = trip.days.reduce((sum, d) => sum + d.km, 0);
  const root = svg("svg", {
    viewBox: "0 0 1000 100",
    preserveAspectRatio: "none",
    class: "h-16 w-full",
    role: "img",
    "aria-label": words.profile,
  });
  let from = 0;
  trip.days.forEach((day, i) => {
    const length = day.profile.at(-1)?.[0] || 1;
    const x = (km: number) => ((from + (km / length) * day.km) / total) * 1000;
    const line = day.profile.map(
      ([km, m]) => `${x(km)},${92 - ((m - low) / range) * 88}`,
    );
    root.append(
      svg("polygon", {
        points: `${x(0)},100 ${line.join(" ")} ${x(length)},100`,
        fill: dayColor(i),
      }),
    );
    from += day.km;
  });
  return root;
}

function dayRow(trip: TripView, day: TripView["days"][number], index: number) {
  const label = trip.thereAndBack
    ? index
      ? words.back
      : words.there
    : `${words.day} ${index + 1}`;
  const dot = element("span", "mt-1 size-3 shrink-0 rounded-full");
  dot.style.background = dayColor(index);
  const row = element(
    "li",
    "flex gap-3 border-t border-border py-3",
    dot,
    element(
      "div",
      "min-w-0 grow",
      element("div", "font-semibold", `${day.from} – ${day.to}`),
      element(
        "div",
        "text-sm text-text-muted",
        [label, day.date && shortDate(day.date)].filter(Boolean).join(" · "),
      ),
    ),
    element(
      "div",
      "shrink-0 text-right text-sm tabular-nums",
      element("div", "font-semibold", `${number.format(day.km)} km`),
      element("div", "text-text-muted", `↑ ${number.format(day.ascent)} m`),
    ),
  );
  if (day.weather) row.children[1]?.append(weatherLine(day.weather));
  if (trip.thereAndBack || index === trip.days.length - 1) return row;
  const hotel = element("div", "mt-1 flex flex-wrap gap-x-2 text-sm");
  if (!day.hotel) {
    hotel.append(words.noHotel);
    hotel.classList.add("text-text-muted");
  } else {
    const { name, price, url, approximate } = day.hotel;
    hotel.append(
      [name, price, approximate && words.about].filter(Boolean).join(" · "),
    );
    if (url) {
      const open = element(
        "button",
        "cursor-pointer font-semibold underline",
        "Booking.com",
      );
      open.onclick = () => void app.openLink({ url });
      hotel.append(open);
    }
  }
  row.children[1]?.append(hotel);
  return row;
}

function openButton(link: string) {
  const button = element(
    "button",
    "cursor-pointer rounded-md bg-accent px-4 py-2.5 text-sm font-bold text-on-accent hover:brightness-95",
    words.open,
  );
  const note = element("p", "text-sm text-danger");
  note.role = "alert";
  button.onclick = async () => {
    const opened = await app.openLink({ url: link }).then(
      (result) => !result.isError,
      () => false,
    );
    note.textContent = opened ? "" : words.notOpened;
  };
  return element("div", "flex flex-col items-start gap-2", button, note);
}

function show(trip: TripView) {
  shown = trip;
  map?.remove();
  map = undefined;
  const sum = (pick: (d: TripView["days"][number]) => number) =>
    number.format(trip.days.reduce((total, d) => total + pick(d), 0));
  const way = trip.thereAndBack && trip.days[0];
  const title = way ? `${way.from} – ${way.to} ${words.andBack}` : trip.name;
  const count = trip.thereAndBack ? 1 : trip.days.length;
  const days = `${count} ${count === 1 ? words.day : words.days}`;
  const box = element(
    "div",
    "aspect-3/2 w-full overflow-hidden rounded-lg border border-border",
  );
  const root = element(
    "div",
    "flex flex-col gap-3 bg-surface p-4 font-sans text-base text-text",
    element(
      "header",
      "",
      element("h1", "text-lg font-semibold", title),
      element(
        "p",
        "text-sm text-text-muted",
        `${days} · ${sum((d) => d.km)} km · ↑ ${sum((d) => d.ascent)} m`,
      ),
      ...(trip.weather ? [weatherLine(trip.weather)] : []),
      ...(trip.noWeather
        ? [
            element(
              "p",
              "text-sm text-text-muted",
              trip.noWeather === "failed"
                ? words.noWeather
                : `${words.forecastFrom} ${shortDate(trip.noWeather.from)}`,
            ),
          ]
        : []),
    ),
    box,
  );
  root.append(
    profile(trip),
    element(
      "ol",
      "",
      ...trip.trains.filter((t) => t.direction === "there").map(trainLine),
      ...trip.days.map((d, i) => dayRow(trip, d, i)),
      ...trip.trains.filter((t) => t.direction === "back").map(trainLine),
    ),
    ...(trip.link ? [openButton(trip.link)] : []),
  );
  document.getElementById("trip")?.replaceChildren(root);
  try {
    drawMap(trip, box);
  } catch (error) {
    console.error(error);
    box.replaceChildren(sketch(trip));
  }
}

maplibre.setWorkerUrl(
  URL.createObjectURL(new Blob([__MAP_WORKER__], { type: "text/javascript" })),
);

app.ontoolresult = ({ structuredContent, content }) => {
  if (structuredContent) return show(structuredContent as TripView);
  const first = content?.[0];
  document
    .getElementById("trip")
    ?.replaceChildren(
      element(
        "p",
        "p-4 font-sans text-sm text-text-muted",
        first?.type === "text" ? first.text : "",
      ),
    );
};
app.onhostcontextchanged = ({ theme }) => {
  if (!theme || theme === document.documentElement.dataset.theme) return;
  applyDocumentTheme(theme);
  if (shown) show(shown);
};
await app.connect();
const theme = app.getHostContext()?.theme;
if (theme && theme !== document.documentElement.dataset.theme) {
  applyDocumentTheme(theme);
  if (shown) show(shown);
}
