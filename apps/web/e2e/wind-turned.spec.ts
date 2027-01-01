import { expect, test } from "@playwright/test";
import { changeTrip, open, screenshots } from "./helpers";

test("turn a day trip around when the wind turned", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=oneWay");
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  const draft = page.getByText("Draft", { exact: true });
  await expect(draft).toBeVisible();

  // On this day the fake wind blows against the ride.
  await changeTrip(page, {
    startDate: "2026-11-12",
    plannedWind: { headwind: 0 },
  });
  await page.reload();
  const notice = page.getByText(/^The wind turned\. Take the train to/);
  await expect(notice).toBeVisible();
  await screenshots(page, info, "wind-turned");

  await page.getByRole("button", { name: "Turn around" }).click();
  await expect(
    page.getByRole("heading", { name: /– Bamberg$/ }).first(),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(draft).toHaveCount(0);

  // On phones the open sheet hides the top bar from the button roles.
  await page.getByLabel("Undo", { exact: true }).first().click();
  await expect(notice).toBeVisible();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Thu 12 Nov, change the date" }),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
});
