import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("an upcoming trip shows its trains", async ({ page, isMobile }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=oneWay");
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  const trains = page.getByRole("link", { name: /\d\d:\d\d.*change/ });
  await expect(trains).toHaveCount(3);
  if (isMobile)
    await page.getByRole("button", { name: "Expand sheet" }).click();
  await page.getByText("Timetable: Transitous").scrollIntoViewIfNeeded();
  await screenshots(page, info, "trip-trains");
});
