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
const back = { ...day, start: day.end, end: day.start };
const trip = {
  name: "Loop from Bamberg",
  link: "https://wayline.example/open#trip",
  thereAndBack: false,
  days: [
    {
      ...day,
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
  thereAndBack: true,
  days: trip.days.map((d) => ({ ...d, date: undefined, hotel: undefined })),
};

const host = (result: unknown) => `<!doctype html>
<body style="margin:0"><iframe style="border:0;width:100%;height:900px"></iframe>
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

for (const { name, shown, labels } of [
  {
    name: "a trip over two days",
    shown: trip,
    labels: ["Loop from Bamberg", "2 days", "Hotel Test", "Day 2"],
  },
  {
    name: "a ride there and back",
    shown: ride,
    labels: ["Bamberg – Coburg and back", "1 day", "There", "Back"],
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
    await page.goto("/claude-host");
    const view = page.frameLocator("iframe");
    for (const label of labels) {
      await expect(view.getByText(label).first()).toBeVisible();
    }
    await expect(view.locator(".maplibregl-marker")).toHaveCount(2);
    await view.getByRole("button", { name: "Open in Wayline" }).click();
    await expect(page).toHaveTitle(trip.link);
    const wide = await view
      .locator("body")
      .evaluate((body) => body.scrollWidth > innerWidth);
    expect(wide).toBe(false);
  });
}
