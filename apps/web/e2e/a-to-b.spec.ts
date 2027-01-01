import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test.skip(({ isMobile }) => isMobile, "The phone layout has its own editor.");

test("plan a trip from A to B and open a proposal", async ({ page }, info) => {
  await open(page, "/multi");
  await page.getByRole("button", { name: "Town or station" }).click();
  await page.getByRole("option", { name: /^Bamberg Town/ }).click();
  await page.getByRole("radio", { name: "A place" }).click();
  await page.getByRole("button", { name: "End" }).click();
  await page.getByRole("combobox").last().fill("Coburg");
  await page.getByRole("option", { name: /^Coburg Town/ }).click();
  await page.getByRole("button", { name: "Show trips" }).click();
  const open1 = page.getByRole("button", { name: "Open trip" });
  await expect(open1).toBeVisible({ timeout: 30_000 });
  await screenshots(page, info, "proposals");

  await open1.click();
  await expect(page).toHaveURL(/\/trips\//);
  await expect(
    page.getByRole("heading", { name: "Bamberg – Coburg" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Day 3 ·/ })).toBeVisible();
  await screenshots(page, info, "trip");
});
