import { expect, open, sampleTrip, test } from "./helpers";

test("drag the ride and set the map time in the sky", async ({ page }) => {
  await open(page, `${sampleTrip}?stage=1`);
  await page.getByText("Weather", { exact: true }).first().click();
  const ride = page.getByRole("slider", { name: "Ride window" });
  await ride.scrollIntoViewIfNeeded();
  await expect(ride).toHaveAttribute("aria-valuenow", "9");

  const box = await ride.boundingBox();
  if (!box) throw new Error("No ride window");
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width / 4, y, { steps: 5 });
  await page.mouse.up();
  await expect(ride).not.toHaveAttribute("aria-valuenow", "9");

  // A click without a drag sets the time and keeps the ride.
  const start = await ride.getAttribute("aria-valuenow");
  const time = page.getByRole("slider", { name: "Time on the map" });
  const before = await time.getAttribute("aria-valuenow");
  await page.mouse.click(x + box.width / 4, y);
  await expect(time).not.toHaveAttribute("aria-valuenow", before ?? "");
  await expect(ride).toHaveAttribute("aria-valuenow", start ?? "");
});
