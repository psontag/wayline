import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("plan a multi-day trip from home", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/new");
  await page.getByRole("link", { name: "Multi-day trip" }).click();
  await expect(
    page.getByRole("heading", { name: "Multi-day trip" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Town or station" }),
  ).toContainText("Bamberg");
  await screenshots(page, info, "multi-day");

  await page.getByRole("button", { name: "Show trips" }).click();
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  const byTrain = page
    .getByText(/^Train home( \d|$)/)
    .and(page.locator("article *"));
  await expect(page.getByText("Loop", { exact: true }).first()).toBeVisible();
  await expect(byTrain.first()).toBeVisible();
  await screenshots(page, info, "multi-day-trips");

  await page.getByRole("radio", { name: "At start" }).click();
  await expect(byTrain).toHaveCount(0);
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
});
