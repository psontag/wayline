import { expect, type Page, test } from "@playwright/test";
import { open } from "./helpers";

// A small phone. The phone project is wider.
test.use({ viewport: { width: 375, height: 812 } });
test.skip(({ isMobile }) => !isMobile, "For phones.");

test.beforeEach(({ page }) =>
  page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  ),
);

/** Labels of buttons, links and choices that are cut off or out of view. */
function cutOff(page: Page) {
  return page.evaluate(() => {
    const controls = "button, a, [role=radio], [role=group] > *";
    const cut = new Set<string>();
    for (const control of document.querySelectorAll(controls)) {
      // The map and proposal titles may shorten.
      if (control.closest("article, [role=region]")) continue;
      for (const el of [control, ...control.querySelectorAll("*")]) {
        const text = el.textContent?.trim();
        const box = el.getBoundingClientRect();
        if (!text || !box.width) continue;
        const wide = el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
        if (wide || box.right > innerWidth + 1) cut.add(text);
      }
      if (control.getAttribute("role") === "radio") {
        const range = document.createRange();
        range.selectNodeContents(control);
        const lines = new Set([...range.getClientRects()].map((r) => r.top));
        if (lines.size > 1) cut.add(control.textContent ?? "");
      }
    }
    return [...cut];
  });
}

test("the start page fits", async ({ page }) => {
  await open(page, "/");
  await expect(
    page.getByRole("button", { name: /^Tomorrow.*km\/h/ }),
  ).toBeVisible();
  expect(await cutOff(page)).toEqual([]);
  await expect(page.getByRole("link", { name: "Explore" })).toBeInViewport();
});

test("a day trip opens without scrolling", async ({ page }) => {
  await open(page, "/day?date=2026-11-09");
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await expect(page.getByRole("button", { name: "Open trip" })).toBeInViewport({
    ratio: 1,
  });
  const ride = page.getByRole("button", { name: /^Ride/ });
  if ((await ride.count()) > 0) await ride.click();
  await expect(page.getByRole("radio", { name: "100 km" })).toBeVisible();
  expect(await cutOff(page)).toEqual([]);
});

test("a multi-day trip starts without scrolling", async ({ page }) => {
  await open(page, "/multi");
  await expect(page.getByRole("button", { name: "Show trips" })).toBeInViewport(
    { ratio: 1 },
  );
  expect(await cutOff(page)).toEqual([]);
});
