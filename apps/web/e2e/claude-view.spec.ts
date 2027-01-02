import { readFile } from "node:fs/promises";
import { expect, test } from "./helpers";

// The view of apps/mcp in a page that stands in for the Claude app, on an
// empty map style.

const day = {
  start: [10.89, 49.89],
  end: [10.97, 50.26],
  line: [
    [10.89, 49.89],
    [10.93, 50.05],
    [10.97, 50.26],
  ],
  profile: [
    [0, 240],
    [25, 320],
    [50, 290],
  ],
  km: 50,
  ascent: 210,
};
const weather = {
  at: [10.93, 50.05],
  sky: "rain",
  min: 9,
  max: 16,
  rain: 0.8,
  wind: "head",
  windKmh: 18,
};
const train = {
  direction: "back",
  from: "Bamberg",
  to: "Karlsruhe",
  url: "https://www.bahn.de/buchung/fahrplan/suche",
  best: {
    departure: "2027-05-09T16:32",
    arrival: "2027-05-09T20:10",
    changes: 1,
    lines: ["RE 4", "ICE 591"],
    reservation: true,
  },
};
const back = { ...day, start: day.end, end: day.start };
const trip = {
  name: "Loop from Bamberg",
  link: "https://wayline.example/open#trip",
  trains: [train],
  thereAndBack: false,
  days: [
    {
      ...day,
      weather,
      date: "2027-05-08",
      from: "Bamberg",
      to: "Coburg",
      hotel: { name: "Hotel Test", price: "94 €", approximate: false },
    },
    { ...back, date: "2027-05-09", from: "Coburg", to: "Bamberg" },
  ],
};
const ride = {
  ...trip,
  trains: [],
  noWeather: { from: "2027-04-23" },
  thereAndBack: true,
  days: trip.days.map((d) => ({
    ...d,
    date: undefined,
    hotel: undefined,
    weather: undefined,
  })),
};

const host = (result: unknown) => `<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<body style="margin:0"><iframe style="border:0;width:100%;height:1200px"></iframe>
<script>
const frame = document.querySelector("iframe");
addEventListener("message", ({ data }) => {
  if (data?.jsonrpc !== "2.0") return;
  const send = (m) =>
    frame.contentWindow.postMessage({ jsonrpc: "2.0", ...m }, "*");
  if (data.method === "ui/initialize")
    send({
      id: data.id,
      result: {
        protocolVersion: data.params.protocolVersion,
        hostInfo: { name: "test", version: "0" },
        hostCapabilities: { openLinks: {} },
        hostContext: { theme: "light" },
      },
    });
  else if (data.method === "ui/open-link") {
    document.title = data.params.url;
    send({ id: data.id, result: {} });
  } else if (data.method === "ui/notifications/initialized")
    send({
      method: "ui/notifications/tool-result",
      params: { content: [], structuredContent: ${JSON.stringify(result)} },
    });
});
frame.src = "/claude-view";
</script>`;

for (const { name, shown, labels, markers } of [
  {
    name: "a trip over two days",
    shown: trip,
    labels: [
      "Loop from Bamberg",
      "2 days",
      "Hotel Test",
      "Day 2",
      "9–16 °C · rain up to 0.8 mm/h · headwind 18 km/h",
      "Train back · Bamberg – Karlsruhe",
      "1 change · RE 4, ICE 591 · Reserve a place for the bike",
    ],
    // Start and stop, weather and train.
    markers: 4,
  },
  {
    name: "a ride there and back",
    shown: ride,
    labels: [
      "Bamberg – Coburg and back",
      "1 day",
      "There",
      "Back",
      "Weather forecast from Fri 23 Apr",
    ],
    markers: 2,
  },
]) {
  test(`the chat shows ${name}`, async ({ page }) => {
    const html = await readFile(
      new URL("../../mcp/dist/view.html", import.meta.url),
      "utf8",
    );
    await page.route("https://tiles.openfreemap.org/**", (r) =>
      r.fulfill({ json: { version: 8, sources: {}, layers: [] } }),
    );
    await page.route("**/claude-view", (r) =>
      r.fulfill({ contentType: "text/html", body: html }),
    );
    await page.route("**/claude-host", (r) =>
      r.fulfill({ contentType: "text/html", body: host(shown) }),
    );
    // Claude makes the frame as tall as the view.
    const width = page.viewportSize()?.width ?? 0;
    await page.setViewportSize({ width, height: 1200 });
    await page.goto("/claude-host");
    const view = page.frameLocator("iframe");
    for (const label of labels) {
      await expect(view.getByText(label).first()).toBeVisible();
    }
    await expect(view.locator(".maplibregl-marker")).toHaveCount(markers);
    await view.getByRole("button", { name: "Open in Wayline" }).click();
    await expect(page).toHaveTitle(trip.link);
    const wide = await view
      .locator("body")
      .evaluate((body) => body.scrollWidth > innerWidth);
    expect(wide).toBe(false);
  });
}
