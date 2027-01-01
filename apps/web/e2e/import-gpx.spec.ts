import { expect, open, screenshots, test } from "./helpers";

type Point = [lon: number, lat: number];

/** A GPX file with a straight ride and a small climb. */
function gpx(name: string, [lon1, lat1]: Point, [lon2, lat2]: Point) {
  const steps = 200;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const at = (a: number, b: number) => a + ((b - a) * i) / steps;
    return `<trkpt lat="${at(lat1, lat2)}" lon="${at(lon1, lon2)}"><ele>${at(250, 300)}</ele></trkpt>`;
  });
  return file(
    `${name}.gpx`,
    `<?xml version="1.0"?><gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${points.join("")}</trkseg></trk></gpx>`,
  );
}

const file = (name: string, text: string) => ({
  name,
  mimeType: "application/gpx+xml",
  buffer: Buffer.from(text),
});

const bamberg: Point = [10.8866, 49.8916];
const lichtenfels: Point = [11.0594, 50.1456];
const coburg: Point = [10.9636, 50.2596];

test("import a trip from GPX files", async ({ page }, info) => {
  await open(page, "/import");
  const create = page.getByRole("button", { name: "Create trip" });
  await expect(create).toBeDisabled();

  const input = page.locator("input[type=file]");
  await input.setInputFiles([
    gpx("2-coburg", lichtenfels, coburg),
    gpx("1-lichtenfels", bamberg, lichtenfels),
    file("broken.gpx", "not a route"),
  ]);
  await expect(
    page.getByText("broken.gpx has no route Wayline can read."),
  ).toBeVisible();
  // Sorted by file name.
  await expect(page.getByText(/^[12]-.*\.gpx$/)).toHaveText([
    "1-lichtenfels.gpx",
    "2-coburg.gpx",
  ]);
  await expect(page.getByLabel("Name")).toHaveValue("Bamberg – Coburg");
  await screenshots(page, info, "import");

  await create.click();
  await expect(page).toHaveURL(/\/trips\//);
  await expect(
    page.getByRole("heading", { name: "Bamberg – Coburg" }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Day 2 Coburg/ }),
  ).toBeVisible();
  await screenshots(page, info, "imported-trip");
});
