import { expect, type Page, test } from "@playwright/test";
import type { Map as MaplibreMap } from "maplibre-gl";
import { sampleTrip } from "./helpers";

/** Base map shapes above our lines, and our lines above base map labels. */
function misplaced(page: Page, background: string) {
  return page.evaluate((background) => {
    const map = (window as { waylineMap?: MaplibreMap }).waylineMap;
    const layers = map?.getStyle()?.layers ?? [];
    const isBase = (layer: (typeof layers)[number]) =>
      "source" in layer && layer.source === "openmaptiles";
    const ids = layers.map((layer) => layer.id);
    const ours = ["hillshade", "network-major", "selected-line"];
    const missing = ours.filter((id) => !ids.includes(id));
    // Each style has layers the other one doesn't.
    if (!ids.includes(background)) missing.push(background);
    if (missing.length) return { missing };

    const at = ours.map((id) => ids.indexOf(id));
    const lowest = Math.min(...at);
    const highest = Math.max(...at);
    return {
      shapesAbove: layers
        .slice(lowest)
        .filter((layer) => isBase(layer) && layer.type !== "symbol")
        .map((layer) => layer.id),
      labelsBelow: layers
        .slice(0, highest)
        .filter((layer) => isBase(layer) && layer.type === "symbol")
        .map((layer) => layer.id),
      inOrder: at.every((index, i) => i === 0 || index > (at[i - 1] ?? 0)),
    };
  }, background);
}

const good = { shapesAbove: [], labelsBelow: [], inOrder: true };
const marker = { dark: "highway_name_other", light: "label_other" };

// Uses the real base styles: their layer order differs and can change.
for (const [first, second] of [
  ["dark", "light"],
  ["light", "dark"],
] as const) {
  test(`routes lie above all roads, ${first} then ${second}`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "The layers are the same on phones.");
    await page.emulateMedia({ colorScheme: first });
    await page.goto(sampleTrip);
    await expect
      .poll(() => misplaced(page, marker[first]), { timeout: 20_000 })
      .toEqual(good);
    await page.emulateMedia({ colorScheme: second });
    await expect
      .poll(() => misplaced(page, marker[second]), { timeout: 20_000 })
      .toEqual(good);
  });
}
