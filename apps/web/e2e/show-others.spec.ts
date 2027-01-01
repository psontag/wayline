import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("show other proposals until none are left", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09");
  const others = page.getByRole("button", { name: "Show others" });
  const none = page.getByText("No other routes left");
  const back = page.getByRole("button", { name: "Previous proposals" });
  await expect(others).toBeVisible({ timeout: 45_000 });
  await expect(back).toHaveCount(0);
  const cards = page.locator("article");
  const first = await cards.allInnerTexts();

  let rounds = 0;
  while (await others.isVisible()) {
    await others.click();
    rounds++;
    await expect(others.or(none)).toBeVisible({ timeout: 45_000 });
    if (rounds === 1) {
      expect(await cards.allInnerTexts()).not.toEqual(first);
      await back.scrollIntoViewIfNeeded();
      await screenshots(page, info, "show-others");
    }
  }
  await expect(none).toBeVisible();
  await screenshots(page, info, "no-others");

  for (; rounds > 0; rounds--) await back.click();
  await expect(back).toHaveCount(0);
  await expect(cards).toHaveCount(first.length);
});
