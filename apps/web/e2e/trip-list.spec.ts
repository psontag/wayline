import { expect, test } from "@playwright/test";
import { open, sampleTrip, screenshots } from "./helpers";

test("trip list opens a trip", async ({ page }, info) => {
  await open(page, "/trips");
  await screenshots(page, info, "trips");
  await page
    .getByRole("button", { name: /^Bamberg – Bad Rodach \(b Coburg\)/ })
    .click();
  await page.getByRole("link", { name: "Open trip" }).click();
  await expect(page).toHaveURL(sampleTrip);
  await expect(
    page.getByRole("heading", { name: /Bamberg – Bad Rodach/ }).first(),
  ).toBeVisible();
  await screenshots(page, info, "sample-trip");
});
