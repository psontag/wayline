import { changeTrip, expect, open, sampleTrip, test } from "./helpers";

test.skip(({ isMobile }) => isMobile, "The phone layout has its own editor.");

test("undo and redo after a reload", async ({ page }) => {
  await open(page, sampleTrip);
  await page.getByRole("button", { name: /^Day 1 ·/ }).click();
  const stop = page.getByRole("heading", { level: 2, name: /^to / });
  const undo = page.getByRole("button", { name: "Undo", exact: true }).first();
  const redo = page.getByRole("button", { name: "Redo", exact: true }).first();
  await expect(stop).toHaveText("to Bayreuth");
  await expect(undo).toBeDisabled();

  const other = page.getByRole("button", { name: /^Stop in / }).first();
  const name = (await other.textContent())?.trim();
  await other.click();
  await expect(stop).toHaveText(`to ${name}`);
  await expect(undo).toBeEnabled();

  await page.reload();
  await expect(stop).toHaveText(`to ${name}`);
  await undo.click();
  await expect(stop).toHaveText("to Bayreuth");
  await expect(redo).toBeEnabled();

  await page.reload();
  await expect(stop).toHaveText("to Bayreuth");
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect(stop).toHaveText(`to ${name}`);
  await expect(undo).toBeEnabled();

  // Changed somewhere else: undo would throw that away.
  await changeTrip(page, { updatedAt: "2026-11-09T10:00:00.000Z" });
  await page.reload();
  await expect(stop).toHaveText(`to ${name}`);
  await expect(undo).toBeDisabled();
});
