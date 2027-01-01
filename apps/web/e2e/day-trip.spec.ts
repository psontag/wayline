import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("plan a day trip for tomorrow", async ({ page, isMobile }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/");
  await expect(
    page.getByRole("heading", { name: "What do you want to ride?" }),
  ).toBeVisible();
  const tomorrow = page.getByRole("button", { name: /^Tomorrow.*km\/h/ });
  await expect(tomorrow).toBeVisible();
  await screenshots(page, info, "start");

  await tomorrow.click();
  await expect(page).toHaveURL(/\/day\?date=.*2026-11-09/);
  await expect(
    page.getByRole("heading", { name: "Day trip", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  const byTrain = page.getByText(/^Train (back|out)/);
  await expect(page.getByText("Loop", { exact: true }).first()).toBeVisible();
  await expect(byTrain).toHaveCount(0);
  await expect(page.getByText(/wind · \d+ km\/h$/)).toBeVisible();
  await screenshots(page, info, "day-trip");

  if (isMobile) await page.getByRole("button", { name: /^Ride/ }).click();
  await page.getByRole("radio", { name: "Any" }).click();
  await expect(byTrain.first()).toBeVisible({ timeout: 45_000 });

  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);

  // On phones the open sheet hides the top bar from the button roles.
  await (
    isMobile
      ? page.getByLabel("Back to proposals")
      : page.getByRole("button", { name: "Proposals", exact: true })
  ).click();
  await expect(page).toHaveURL(/\/day\?.*train=any/);
});
