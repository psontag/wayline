import {
  expect,
  type Page,
  test as base,
  type TestInfo,
} from "@playwright/test";
import { join } from "node:path";

export { expect };

/**
 * Messages that are fine:
 * - The tests cut off the elevation service.
 * - A theme swap drops our map layers until the next style event. A layer that
 *   renders in between has nothing to go below. layer-order.spec.ts checks that
 *   they all come back.
 */
const expected =
  /elevation-tiles-prod|Cannot add layer "[^"]+" before non-existing layer/;

/** Fails a test when the app throws or logs an error, even if it goes on. */
export const test = base.extend<{ noErrors: undefined }>({
  noErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      // A reload cuts off what the old page still loads. WebKit logs that as
      // errors, until the new page is there.
      let leaving = false;
      page.on("request", (request) => {
        if (request.isNavigationRequest() && !request.frame().parentFrame())
          leaving = true;
      });
      page.on("framenavigated", (frame) => {
        if (!frame.parentFrame()) leaving = false;
      });
      page.on("pageerror", (error) => {
        if (!leaving) errors.push(error.stack ?? error.message);
      });
      page.on("console", (message) => {
        const text = `${message.text()} ${message.location().url}`;
        if (message.type() === "error" && !leaving && !expected.test(text))
          errors.push(text);
      });
      await use(undefined);
      expect(errors, "Errors in the browser").toEqual([]);
    },
    { auto: true },
  ],
});

// Default dates and the fake weather depend on today.
const today = new Date("2026-11-08T10:00:00+01:00");
export const sampleTrip = "/trips/sample-bamberg-bad-rodach";

/** An empty base map. Fonts stay, for the labels of our own layers. */
const emptyStyle = (background: string) => ({
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": background },
    },
  ],
});

/** Drawing the real map takes most of the time on a machine without a GPU. */
async function skipBaseMap(page: Page) {
  await page.route("https://tiles.openfreemap.org/styles/*", (route) =>
    route.fulfill({
      json: emptyStyle(
        route.request().url().endsWith("dark") ? "#0c0c0c" : "#f2f3f0",
      ),
    }),
  );
  await page.route(
    "https://s3.amazonaws.com/elevation-tiles-prod/**",
    (route) => route.abort(),
  );
}

export async function open(page: Page, path: string, { realMap = false } = {}) {
  if (!realMap) await skipBaseMap(page);
  await page.clock.setFixedTime(today);
  await page.goto(path);
}

/**
 * Waits until the network is quiet for half a second. Not "networkidle": that
 * never comes when a reload cuts off the start of a worker.
 */
async function quiet(page: Page) {
  const events = ["request", "requestfinished", "requestfailed"] as const;
  let last = Date.now();
  const seen = () => {
    last = Date.now();
  };
  for (const event of events) page.on(event as "request", seen);
  const end = Date.now() + 10_000;
  while (Date.now() - last < 500 && Date.now() < end)
    await page.waitForTimeout(100);
  for (const event of events) page.off(event as "request", seen);
}

/** Saves the page in light and dark to e2e/out/screenshots/<project>/. */
export async function screenshots(page: Page, info: TestInfo, name: string) {
  const dir = join(import.meta.dirname, "out/screenshots", info.project.name);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await quiet(page);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, `${name}-${colorScheme}.png`) });
  }
  await page.emulateMedia({ colorScheme: null });
}

/** Changes the open trip in browser storage. Reload to see it. */
export async function changeTrip(page: Page, change: object) {
  const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await page.evaluate(
    ([key, change]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("wayline");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("trips", "readwrite");
          const store = tx.objectStore("trips");
          const get = store.get(key);
          get.onsuccess = () => store.put({ ...get.result, ...change }, key);
          tx.onerror = () => reject(tx.error);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    [`trip:${id}`, change] as const,
  );
}
