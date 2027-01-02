import { changeTrip, expect, open, screenshots, test } from "./helpers";

test("a day trip opens in its day", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=none");
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await page.getByRole("button", { name: "Open trip" }).click();
  await expect(page).toHaveURL(/\/trips\//);
  await expect(page.getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ride/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Dates/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "All days" })).toHaveCount(0);
  // A loop has other loops to pick from.
  await expect(page.getByText(/^via /).first()).toBeVisible({
    timeout: 30_000,
  });
  await screenshots(page, info, "day-trip-open");

  const time = page.getByRole("combobox", { name: "Start time" });
  await expect(time).toHaveText("09:00");
  await time.click();
  await page.getByRole("option", { name: "11:30" }).click();
  await expect(time).toHaveText("11:30");
  await expect(page.getByText("Draft", { exact: true })).toHaveCount(0);

  await page.locator("input[type=date]").fill("2026-11-10");
  await expect(
    page.getByRole("button", { name: "Tue 10 Nov, change the date" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Trip menu" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "Trip name" }).fill("After work");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "After work" }).first(),
  ).toBeVisible();

  // The date is over.
  await changeTrip(page, { startDate: "2026-11-02" });
  await page.reload();
  await expect(page.getByText("Did you ride it?")).toBeVisible();
  await expect(time).toHaveText("11:30");
});
