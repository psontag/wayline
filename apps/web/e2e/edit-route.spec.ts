import type { Page } from "@playwright/test";
import type { GeoJSONSource, Map as MaplibreMap } from "maplibre-gl";
import { expect, open, sampleTrip, test } from "./helpers";

type XY = { x: number; y: number };
type MapWindow = { waylineMap?: MaplibreMap };

/** A spot on the route that no marker covers, this share of the way along. */
const onRoute = (page: Page, share: number) =>
  page.evaluate((share): XY | undefined => {
    const map = (window as MapWindow).waylineMap;
    const source = map?.getSource<GeoJSONSource>("legs");
    const data = source?.serialize().data;
    if (!map || typeof data !== "object" || data.type !== "FeatureCollection")
      return;
    const { left, top } = map.getCanvas().getBoundingClientRect();
    const free = data.features
      .flatMap(({ geometry }) =>
        geometry.type === "LineString" ? geometry.coordinates : [],
      )
      .map(([lon = 0, lat = 0]) => {
        const { x, y } = map.project([lon, lat]);
        return { x: x + left, y: y + top };
      })
      .filter(({ x, y }) => document.elementFromPoint(x, y)?.matches("canvas"));
    return free[Math.floor(free.length * share)];
  }, share);

const view = (page: Page) =>
  page.evaluate(() => {
    const map = (window as MapWindow).waylineMap;
    return map && [map.getZoom(), ...map.getCenter().toArray()];
  });

async function drag(page: Page, from: XY | undefined, by: XY) {
  if (!from) throw new Error("Nothing to drag");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + by.x, from.y + by.y, { steps: 8 });
  await page.mouse.up();
}

async function openDay(page: Page) {
  await open(page, `${sampleTrip}?stage=0`);
  await expect.poll(() => onRoute(page, 0.5)).toBeTruthy();
  // The other ways of the day, which zoom the map once.
  await expect(page.getByRole("row").nth(3)).toBeVisible();
  let last = "";
  await expect
    .poll(
      async () => {
        const before = last;
        last = JSON.stringify(await view(page));
        return last === before;
      },
      { intervals: [500] },
    )
    .toBe(true);
}

const marker = (page: Page) => page.getByRole("button", { name: /^Via point/ });
const points = (page: Page) =>
  page.getByRole("list", { name: "Via points" }).getByRole("listitem");

test.skip(({ isMobile }) => isMobile, "Dragging needs a mouse.");

test("a dropped point moves the route and the map stays", async ({ page }) => {
  await openDay(page);
  const before = await view(page);
  await drag(page, await onRoute(page, 0.5), { x: 15, y: 60 });
  await expect(points(page)).toHaveCount(1);
  const added = await points(page).innerText();

  // The note leaves the point free.
  const box = await marker(page).first().boundingBox();
  const center = box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const note = await page.getByText("is now").first().boundingBox();
  expect(center && note && Math.abs(center.y - note.y)).toBeGreaterThan(60);

  await drag(page, center ?? undefined, { x: 40, y: 30 });
  await expect(points(page)).not.toHaveText(added);
  await page.waitForTimeout(2500);
  expect(await view(page)).toEqual(before);
});

test("a second quick drag is not lost", async ({ page }) => {
  await openDay(page);
  const first = await onRoute(page, 0.3);
  const second = await onRoute(page, 0.6);
  // The map only reacts to a mouse once it has moved.
  await page.mouse.move(first?.x ?? 0, first?.y ?? 0);
  // All in one go, so the first edit is still running for the second.
  await page.evaluate(
    (drags) => {
      const canvas = document.querySelector("canvas.maplibregl-canvas");
      for (const { from, by } of drags) {
        const send = (type: string, x = 0, y = 0) =>
          canvas?.dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              cancelable: true,
              clientX: (from?.x ?? 0) + x,
              clientY: (from?.y ?? 0) + y,
            }),
          );
        send("mousemove");
        send("mousedown");
        send("mousemove", by.x, by.y);
        send("mouseup", by.x, by.y);
      }
    },
    [
      { from: first, by: { x: 10, y: -60 } },
      { from: second, by: { x: 15, y: 60 } },
    ],
  );
  await expect(points(page)).toHaveCount(2);
});
