import { expect, test } from "@playwright/test";
import { open, sampleTrip, screenshots } from "./helpers";

test("the real map draws", async ({ page, isMobile }, info) => {
  test.skip(isMobile, "One check of the map service is enough.");
  const tile = page.waitForResponse(
    (response) =>
      response.url().startsWith("https://tiles.openfreemap.org/") &&
      response.url().endsWith(".pbf") &&
      !response.url().includes("/fonts/"),
  );
  await open(page, sampleTrip, { realMap: true });
  expect((await tile).ok()).toBe(true);
  await screenshots(page, info, "real-map");
});
