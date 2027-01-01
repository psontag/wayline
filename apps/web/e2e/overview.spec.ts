import type { Page } from "@playwright/test";
import { expect, open, screenshots, test } from "./helpers";

type StoredTrip = {
  id: string;
  name: string;
  status?: string;
  startDate?: string;
  updatedAt: string;
  stages: unknown[];
};

const sampleKey = "trip:sample-bamberg-bad-rodach";

/** Adds copies of the sample trip. The clock is at Sun 8 Nov 2026. */
async function addTrips(page: Page) {
  await open(page, "/trips");
  await expect(page.getByText("Bamberg – Bad Rodach")).toBeVisible();
  await page.evaluate(async (sampleKey) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("wayline");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const store = db.transaction("trips", "readwrite").objectStore("trips");
    const sample = await new Promise<StoredTrip>((resolve) => {
      const request = store.get(sampleKey);
      request.onsuccess = () => resolve(request.result as StoredTrip);
    });
    const copies: Partial<StoredTrip>[] = [
      { id: "idea", name: "Idea", startDate: undefined },
      { id: "past", name: "Past", startDate: "2026-10-01" },
      {
        id: "ridden",
        name: "Ridden",
        startDate: "2026-07-04",
        status: "completed",
      },
      {
        id: "draft",
        name: "Opened",
        startDate: undefined,
        status: "draft",
        updatedAt: "2026-11-01T08:00:00.000Z",
      },
      {
        id: "old-draft",
        name: "Forgotten",
        startDate: undefined,
        status: "draft",
        updatedAt: "2026-09-01T08:00:00.000Z",
      },
    ];
    for (const copy of copies) {
      store.put(
        { ...sample, ...copy, stages: sample.stages.slice(0, 1) },
        `trip:${copy.id}`,
      );
    }
    await new Promise((resolve) => {
      store.transaction.oncomplete = resolve;
    });
    db.close();
  }, sampleKey);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Idea/ })).toBeVisible();
}

const section = (page: Page, name: RegExp) =>
  page.locator("section").filter({ has: page.getByRole("button", { name }) });

test("trips are grouped and drafts go away", async ({ page }, info) => {
  await addTrips(page);
  await expect(
    section(page, /^Want to ride/).getByRole("button", { name: /^Idea/ }),
  ).toBeVisible();
  await expect(
    section(page, /^Completed 2026/).getByRole("button", { name: /^Ridden/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Drafts/ }).click();
  await expect(page.getByRole("button", { name: /^Opened/ })).toBeVisible();
  await expect(page.getByText("Forgotten")).toHaveCount(0);
  await screenshots(page, info, "trips-groups");
});

test("a past trip asks if it was ridden", async ({ page }) => {
  await addTrips(page);
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(
    section(page, /^Completed 2026/).getByRole("button", { name: /^Past/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(
    section(page, /^Want to ride/).getByRole("button", { name: /^Past/ }),
  ).toBeVisible();
});

test("several trips are deleted with undo", async ({ page }, info) => {
  await addTrips(page);
  const idea = page.getByRole("button", { name: /^Idea/ });
  const ridden = page.getByRole("button", { name: /^Ridden/ });
  const select = async () => {
    await page.getByRole("checkbox", { name: "Select Idea" }).click();
    await page.getByRole("checkbox", { name: "Select Ridden" }).click();
  };
  await select();
  await expect(page.getByText("2 selected")).toBeVisible();
  await screenshots(page, info, "trips-selected");

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(idea).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(idea).toBeVisible();

  // Undo stays on the next screen.
  await select();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("link", { name: "New trip" }).first().click();
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("link", { name: "Trips", exact: true }).click();
  await expect(idea).toBeVisible();

  await select();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByText("2 trips deleted.")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Past/ })).toBeVisible();
  await expect(idea).toHaveCount(0);
  await expect(ridden).toHaveCount(0);
});

test("filters stay in the URL", async ({ page }) => {
  await addTrips(page);
  await page.getByRole("button", { name: /^Completed \d+$/ }).click();
  await expect(page.getByRole("button", { name: /^Idea/ })).toHaveCount(0);
  await expect(page).toHaveURL("/trips?status=completed");
  // The address before the list had its own page.
  await open(page, "/?status=completed");
  await expect(page).toHaveURL("/trips?status=completed");
  await expect(page.getByRole("button", { name: /^Ridden/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Idea/ })).toHaveCount(0);
  await page.getByRole("searchbox").fill("nowhere");
  await expect(page.getByText("No trips fit these filters.")).toBeVisible();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByRole("button", { name: /^Idea/ })).toBeVisible();
  await expect(page).toHaveURL("/trips");
});

test("a draft stays once it is kept", async ({ page }) => {
  await addTrips(page);
  await open(page, "/trips/draft");
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(page.getByRole("button", { name: "Keep" })).toHaveCount(0);
  await open(page, "/trips");
  await expect(
    section(page, /^Want to ride/).getByRole("button", { name: /^Opened/ }),
  ).toBeVisible();
});

test("opened proposals are drafts, not plans", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("wayline.homeStation", "Bamberg"),
  );
  await open(page, "/day?date=2026-11-09&train=none");
  const openTrip = page.getByRole("button", { name: "Open trip" });
  for (const letter of ["A", "B"]) {
    await expect(page.getByRole("progressbar")).toHaveCount(0, {
      timeout: 45_000,
    });
    await page
      .locator("article")
      .getByRole("button", { name: new RegExp(`^${letter} ?Via`) })
      .click();
    await openTrip.click();
    await expect(page).toHaveURL(/\/trips\//);
    await page.goBack();
  }
  await open(page, "/trips");
  await expect(page.getByRole("button", { name: /^Planned 1$/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Drafts ?2/ })).toBeVisible();
  await expect(page.getByText("Did you ride it?")).toHaveCount(0);
});
