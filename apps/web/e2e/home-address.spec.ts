import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("start a day trip at the home address", async ({ page }, info) => {
  await open(page, "/settings");
  await page.getByRole("button", { name: /^Home address/ }).click();
  await page.getByPlaceholder("Street, number, town").fill("Lange Straße 12");
  await page.getByRole("option", { name: /^Lange Straße 12/ }).click();
  await expect(
    page.getByRole("button", { name: /^Home address/ }),
  ).toContainText("Lange Straße 12, 96047 Bamberg");
  await screenshots(page, info, "settings");

  await page.goto("/day?train=none");
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  await expect(
    page.getByRole("heading", { name: /^Loop from Home/ }),
  ).toBeVisible();
  await screenshots(page, info, "home-loop");
});
