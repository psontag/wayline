import { expect, test } from "@playwright/test";
import { open, screenshots } from "./helpers";

test("discard a proposal and bring it back", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09");
  const others = page.getByRole("button", { name: "Show others" });
  const skeleton = page.getByRole("complementary").getByRole("status");
  const discard = page.getByRole("button", { name: "Discard proposal A" });
  const section = page.getByRole("button", { name: /^Discarded/ });
  const back = page.getByRole("button", { name: /Bring back$/ });
  const cards = page.locator("article");
  // Names and tags depend on the other cards, the distance doesn't.
  const distance = cards.first().getByText(/^\d+ km$/);
  await expect(others).toBeVisible({ timeout: 45_000 });
  const count = await cards.count();
  const first = await distance.first().innerText();
  await expect(section).toHaveCount(0);

  // Undo puts the card back in its place.
  await discard.click();
  await expect(distance.first()).not.toHaveText(first);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(distance.first()).toHaveText(first);
  await expect(section).toHaveCount(0);

  // Another route moves in.
  await discard.click();
  await expect(section).toBeVisible();
  await expect(cards).toHaveCount(count, { timeout: 45_000 });
  await screenshots(page, info, "discard");

  // A new search leaves it out, until it is brought back.
  await page.reload();
  await expect(others).toBeVisible({ timeout: 45_000 });
  await expect(skeleton).toHaveCount(0);
  await expect(distance.first()).not.toHaveText(first);
  await section.click();
  await back.scrollIntoViewIfNeeded();
  await screenshots(page, info, "discarded");
  await back.click();
  await expect(section).toHaveCount(0);
  await expect(others).toBeVisible({ timeout: 45_000 });
  await expect(distance.first()).toHaveText(first);
});
