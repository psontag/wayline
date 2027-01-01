import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("explore the areas and the signed routes", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/");
  await page.getByRole("link", { name: "Explore" }).click();
  await expect(
    page.getByRole("heading", { name: "Explore", exact: true }),
  ).toBeVisible();
  const areas = page.getByRole("list", { name: "Areas", exact: true });
  const best = page.getByRole("list", { name: "Best for these days" });
  await expect(best.or(areas).first()).toBeVisible();
  await screenshots(page, info, "explore");

  await page.getByRole("button", { name: /^Coburger Land/ }).click();
  await expect(
    page.getByRole("heading", { name: "Coburger Land" }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await expect(
    page.getByRole("button", { name: "Open trip" }).first(),
  ).toBeVisible();
  await screenshots(page, info, "explore-trips");

  await page.getByRole("button", { name: "Explore" }).click();
  await page.getByRole("radio", { name: "Signed routes" }).click();
  await page
    .getByRole("radio", { name: /^Brauereien- und Bierkellertour/ })
    .click();
  await screenshots(page, info, "explore-routes");
  await page.getByRole("button", { name: /^Ride .* of / }).click();
  await expect(
    page.getByRole("heading", { name: "Brauereien- und Bierkellertour" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
});
