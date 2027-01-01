import { expect, test } from "@playwright/test";
import { changeTrip, open, sampleTrip, screenshots } from "./helpers";

test.describe("desktop flows", () => {
  test.skip(({ isMobile }) => isMobile, "The phone layout has its own editor.");

  test("plan a trip from A to B and open a proposal", async ({
    page,
  }, info) => {
    await open(page, "/multi");
    await page.getByRole("button", { name: "Town or station" }).click();
    await page.getByRole("option", { name: /^Bamberg Town/ }).click();
    await page.getByRole("radio", { name: "A place" }).click();
    await page.getByRole("button", { name: "End" }).click();
    await page.getByRole("combobox").last().fill("Coburg");
    await page.getByRole("option", { name: /^Coburg Town/ }).click();
    await page.getByRole("button", { name: "Show trips" }).click();
    const open1 = page.getByRole("button", { name: "Open trip" });
    await expect(open1).toBeVisible({ timeout: 30_000 });
    await screenshots(page, info, "proposals");

    await open1.click();
    await expect(page).toHaveURL(/\/trips\//);
    await expect(
      page.getByRole("heading", { name: "Bamberg – Coburg" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Day 3 ·/ })).toBeVisible();
    await screenshots(page, info, "trip");
  });

  test("move a stop and keep it after a reload", async ({ page }, info) => {
    await open(page, sampleTrip);
    await page.getByRole("button", { name: /^Day 1 ·/ }).click();
    const stop = page.getByRole("heading", { level: 2, name: /^to / });
    const before = await stop.textContent();

    const other = page.getByRole("button", { name: /^Stop in / }).first();
    const name = (await other.textContent())?.trim();
    await other.click();
    await expect(stop).toHaveText(`to ${name}`);
    expect(before).not.toBe(`to ${name}`);
    await screenshots(page, info, "day");

    // The selected day is in the URL, so the reload opens it again.
    await page.reload();
    await expect(stop).toHaveText(`to ${name}`);
  });
});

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

test("ride in a direction picked on the map", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09");
  const others = page.getByRole("button", { name: "Show others" });
  const clear = page.getByRole("button", { name: /^Direction South/ });
  const pick = page.getByRole("button", { name: /^Ride this way/ });
  await expect(others).toBeVisible({ timeout: 45_000 });

  // Below the start, away from the routes.
  const map = page.getByRole("region", { name: "Map with the proposals" });
  const box = await map.boundingBox();
  if (!box) throw new Error("No map");
  await map.click({ position: { x: 0.35 * box.width, y: box.height - 25 } });
  await expect(pick).toContainText("South");
  await screenshots(page, info, "direction-offer");
  await pick.click();
  await expect(page).toHaveURL(/toward=s/);
  await expect(clear).toBeVisible();
  await expect(others).toBeVisible({ timeout: 45_000 });
  await screenshots(page, info, "direction");

  await clear.click();
  await expect(page).not.toHaveURL(/toward/);
  await expect(clear).toHaveCount(0);
});

test("start a day trip at the home address", async ({ page }, info) => {
  await open(page, "/settings");
  await page.getByRole("button", { name: /^Home address/ }).click();
  await page.getByPlaceholder("Street, number, town").fill("Lange Straße 12");
  await page.getByRole("option", { name: /^Lange Straße 12/ }).click();
  await expect(
    page.getByRole("button", { name: /^Home address/ }),
  ).toContainText("Lange Straße 12, 96047 Bamberg");
  await screenshots(page, info, "settings");

  await page.goto("/day?train=none");
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  await expect(
    page.getByRole("heading", { name: /^Loop from Home/ }),
  ).toBeVisible();
  await screenshots(page, info, "home-loop");
});

test("plan a multi-day trip from home", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/new");
  await page.getByRole("link", { name: "Multi-day trip" }).click();
  await expect(
    page.getByRole("heading", { name: "Multi-day trip" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Town or station" }),
  ).toContainText("Bamberg");
  await screenshots(page, info, "multi-day");

  await page.getByRole("button", { name: "Show trips" }).click();
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  const byTrain = page
    .getByText(/^Train home( \d|$)/)
    .and(page.locator("article *"));
  await expect(page.getByText("Loop", { exact: true }).first()).toBeVisible();
  await expect(byTrain.first()).toBeVisible();
  await screenshots(page, info, "multi-day-trips");

  await page.getByRole("radio", { name: "At start" }).click();
  await expect(byTrain).toHaveCount(0);
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
});

test("explore the areas and the signed routes", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/");
  await page.getByRole("link", { name: "Explore" }).click();
  await expect(
    page.getByRole("heading", { name: "Explore", exact: true }),
  ).toBeVisible();
  const areas = page.getByRole("list", { name: "Areas", exact: true });
  const best = page.getByRole("list", { name: "Best for these days" });
  await expect(best.or(areas).first()).toBeVisible();
  await screenshots(page, info, "explore");

  await page.getByRole("button", { name: /^Coburger Land/ }).click();
  await expect(
    page.getByRole("heading", { name: "Coburger Land" }),
  ).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await expect(
    page.getByRole("button", { name: "Open trip" }).first(),
  ).toBeVisible();
  await screenshots(page, info, "explore-trips");

  await page.getByRole("button", { name: "Explore" }).click();
  await page.getByRole("radio", { name: "Signed routes" }).click();
  await page
    .getByRole("radio", { name: /^Brauereien- und Bierkellertour/ })
    .click();
  await screenshots(page, info, "explore-routes");
  await page.getByRole("button", { name: /^Ride .* of / }).click();
  await expect(
    page.getByRole("heading", { name: "Brauereien- und Bierkellertour" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
});

test("turn a day trip around when the wind turned", async ({ page }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=oneWay");
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  const draft = page.getByText("Draft", { exact: true });
  await expect(draft).toBeVisible();

  // On this day the fake wind blows against the ride.
  await changeTrip(page, {
    startDate: "2026-11-12",
    plannedWind: { headwind: 0 },
  });
  await page.reload();
  const notice = page.getByText(/^The wind turned\. Take the train to/);
  await expect(notice).toBeVisible();
  await screenshots(page, info, "wind-turned");

  await page.getByRole("button", { name: "Turn around" }).click();
  await expect(
    page.getByRole("heading", { name: /– Bamberg$/ }).first(),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
  await expect(draft).toHaveCount(0);

  // On phones the open sheet hides the top bar from the button roles.
  await page.getByLabel("Undo", { exact: true }).first().click();
  await expect(notice).toBeVisible();
  await page.getByRole("button", { name: "Keep it" }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Thu 12 Nov, change the date" }),
  ).toBeVisible();
  await expect(notice).toHaveCount(0);
});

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

test("an upcoming trip shows its trains", async ({ page, isMobile }, info) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=oneWay");
  await expect(page.getByRole("progressbar")).toHaveCount(0, {
    timeout: 45_000,
  });
  await page.getByRole("button", { name: "Open trip" }).click({
    timeout: 45_000,
  });
  await expect(page).toHaveURL(/\/trips\//);
  const trains = page.getByRole("link", { name: /\d\d:\d\d.*change/ });
  await expect(trains).toHaveCount(3);
  if (isMobile)
    await page.getByRole("button", { name: "Expand sheet" }).click();
  await page.getByText("Timetable: Transitous").scrollIntoViewIfNeeded();
  await screenshots(page, info, "trip-trains");
});

test("trip list opens a trip", async ({ page }, info) => {
  await open(page, "/trips");
  await screenshots(page, info, "trips");
  await page
    .getByRole("button", { name: /^Bamberg – Bad Rodach \(b Coburg\)/ })
    .click();
  await page.getByRole("link", { name: "Open trip" }).click();
  await expect(page).toHaveURL(sampleTrip);
  await expect(
    page.getByRole("heading", { name: /Bamberg – Bad Rodach/ }).first(),
  ).toBeVisible();
  await screenshots(page, info, "sample-trip");
});
