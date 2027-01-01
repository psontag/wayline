import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("ride in a direction picked on the map", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09");
  const others = page.getByRole("button", { name: "Show others" });
  const clear = page.getByRole("button", { name: /^Direction South/ });
  const pick = page.getByRole("button", { name: /^Ride this way/ });
  await expect(others).toBeVisible({ timeout: 45_000 });

  // Below the start, away from the routes.
  const map = page.getByRole("region", { name: "Map with the proposals" });
  const box = await map.boundingBox();
  if (!box) throw new Error("No map");
  await map.click({ position: { x: 0.35 * box.width, y: box.height - 25 } });
  await expect(pick).toContainText("South");
  await screenshots(page, info, "direction-offer");
  await pick.click();
  await expect(page).toHaveURL(/toward=s/);
  await expect(clear).toBeVisible();
  await expect(others).toBeVisible({ timeout: 45_000 });
  await screenshots(page, info, "direction");

  await clear.click();
  await expect(page).not.toHaveURL(/toward/);
  await expect(clear).toHaveCount(0);
});
