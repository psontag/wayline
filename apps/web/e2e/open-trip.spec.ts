import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { expect, open, screenshots, test } from "./helpers";

const sample = new URL(
  "../public/data/mock/oberfranken/sample-trip.json",
  import.meta.url,
);

test("a link from the chat opens its trip as a draft, once", async ({
  page,
}) => {
  const trip = JSON.parse(await readFile(sample, "utf8")) as object;
  const json = JSON.stringify({ ...trip, name: "From the chat" });
  const path = `/open#${gzipSync(json).toString("base64url")}`;
  await open(page, path);
  await expect(page).toHaveURL(/\/trips\/chat-[0-9a-f]{32}/);
  await expect(page.getByText("From the chat").first()).toBeVisible();
  const first = page.url();

  await page.goto("/trips");
  await expect(page.getByRole("button", { name: /Drafts/ })).toBeVisible();
  // The page moves on to the trip before it has loaded. WebKit calls that an
  // interrupted navigation.
  await page.goto(path).catch(() => undefined);
  await expect(page).toHaveURL(first);
  await expect(page.getByText("From the chat").first()).toBeVisible();

  await page.goto("/trips");
  await page.getByRole("button", { name: /Drafts/ }).click();
  await expect(page.getByText("From the chat")).toHaveCount(1);
});

test("a link without a trip says what to do", async ({ page }, info) => {
  await open(page, "/open");
  await expect(page.getByRole("alert")).toContainText("This link has no trip");
  await screenshots(page, info, "open-trip-empty");
});
