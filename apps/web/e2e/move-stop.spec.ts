import { expect, test } from "@playwright/test";
import { open, sampleTrip, screenshots } from "./helpers";

test.skip(({ isMobile }) => isMobile, "The phone layout has its own editor.");

test("move a stop and keep it after a reload", async ({ page }, info) => {
  await open(page, sampleTrip);
  await page.getByRole("button", { name: /^Day 1 ·/ }).click();
  const stop = page.getByRole("heading", { level: 2, name: /^to / });
  const before = await stop.textContent();

  const other = page.getByRole("button", { name: /^Stop in / }).first();
  const name = (await other.textContent())?.trim();
  await other.click();
  await expect(stop).toHaveText(`to ${name}`);
  expect(before).not.toBe(`to ${name}`);
  await screenshots(page, info, "day");

  // The selected day is in the URL, so the reload opens it again.
  await page.reload();
  await expect(stop).toHaveText(`to ${name}`);
});
