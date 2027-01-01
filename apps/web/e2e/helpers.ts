import type { Page, TestInfo } from "@playwright/test";
import { join } from "node:path";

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

/** Saves the page in light and dark to e2e/out/screenshots/<project>/. */
export async function screenshots(page: Page, info: TestInfo, name: string) {
  const dir = join(import.meta.dirname, "out/screenshots", info.project.name);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    // The base map comes from the network. Give up waiting after a while.
    await page
      .waitForLoadState("networkidle", { timeout: 10_000 })
      .catch(() => {});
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
