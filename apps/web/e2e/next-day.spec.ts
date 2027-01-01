import type { Page } from "@playwright/test";
import { expect, open, test } from "./helpers";

test.beforeEach(({ page }) =>
  page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  ),
);

/** The app stays open until the next morning, Mon 9 Nov. */
async function sleep(page: Page) {
  await page.clock.setFixedTime(new Date("2026-11-09T08:00:00+01:00"));
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
}

test("the start page moves on to the next day", async ({ page }) => {
  await open(page, "/");
  const tomorrow = page.getByRole("button", { name: /^Tomorrow/ });
  await expect(tomorrow).toBeVisible();
  await sleep(page);
  await tomorrow.click();
  await expect(page).toHaveURL(/date=.*2026-11-10/);
});

test("tomorrow's day trip is today's the next day", async ({
  page,
  isMobile,
}) => {
  await open(page, "/day?date=2026-11-09");
  if (isMobile) await page.getByRole("button", { name: /^Ride/ }).click();
  const day = (name: RegExp) => page.getByRole("button", { name });
  await expect(day(/^Tomorrow/)).toHaveAttribute("aria-pressed", "true");
  await sleep(page);
  await expect(day(/^Today/)).toHaveAttribute("aria-pressed", "true");
});
