import { expect, type Page, test } from "@playwright/test";
import { open, sampleTrip, screenshots } from "./helpers";

test.skip(({ isMobile }) => !isMobile, "Desktop saves the file.");

/** Replaces the share menu. The first `blocked` calls need a new tap. */
async function fakeShare(page: Page, blocked = 0) {
  const shared: string[][] = [];
  await page.exposeFunction("onShared", (names: string[]) => {
    shared.push(names);
  });
  await page.addInitScript((blocked) => {
    let calls = 0;
    navigator.canShare = () => true;
    navigator.share = async (data) => {
      if (calls++ < blocked) throw new DOMException("", "NotAllowedError");
      const { onShared } = window as unknown as {
        onShared: (names: string[]) => Promise<void>;
      };
      await onShared((data?.files ?? []).map((file) => file.name));
    };
  }, blocked);
  return shared;
}

const files = [["bamberg-bad-rodach-b-coburg.gpx"]];

test("the trip editor shares the GPX file", async ({ page }) => {
  const shared = await fakeShare(page);
  await open(page, sampleTrip);
  // The open sheet hides the header from the accessibility tree.
  await page.getByRole("button", { name: "More", includeHidden: true }).click();
  await page.getByRole("menuitem", { name: "Export GPX" }).click();
  await expect.poll(() => shared).toEqual(files);
});

test("the trip list asks for a tap when sharing needs one", async ({
  page,
}, info) => {
  const shared = await fakeShare(page, 1);
  await open(page, "/trips");
  await page
    .getByRole("checkbox", { name: "Select Bamberg – Bad Rodach" })
    .click();
  await page.getByRole("button", { name: "GPX", exact: true }).click();
  await expect(
    page.getByText("GPX file ready.", { exact: true }),
  ).toBeVisible();
  expect(shared).toEqual([]);
  await screenshots(page, info, "gpx-ready");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect.poll(() => shared).toEqual(files);
  await expect(page.getByText("GPX file ready.", { exact: true })).toHaveCount(
    0,
  );
});
