import type { Trip } from "@wayline/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { exportGpx } from "./gpx";

const trip = { name: "Bamberg – Kulmbach", stages: [] } as unknown as Trip;
const downloads: string[] = [];
const share = vi.fn<(data: { files: File[] }) => Promise<void>>();

function device({ touch = true, accepts = true } = {}) {
  vi.stubGlobal("matchMedia", () => ({ matches: touch }));
  vi.stubGlobal("navigator", { share, canShare: () => accepts });
}

const fails = (name: string) =>
  share.mockRejectedValueOnce(new DOMException("", name));

beforeEach(() => {
  downloads.length = 0;
  share.mockReset().mockResolvedValue();
  vi.stubGlobal("document", {
    createElement: () => ({
      download: "",
      click() {
        downloads.push(this.download);
      },
    }),
  });
  device();
});
afterEach(() => vi.unstubAllGlobals());

test("a phone shares the file", async () => {
  await exportGpx([trip]);
  const [file] = share.mock.calls[0]![0].files;
  expect(file?.name).toBe("bamberg-kulmbach.gpx");
  expect(await file?.text()).toContain("<gpx");
  expect(downloads).toEqual([]);
});

test("several trips are shared at once, each with its own name", async () => {
  await exportGpx([trip, trip]);
  expect(share).toHaveBeenCalledOnce();
  expect(share.mock.calls[0]![0].files.map((f) => f.name)).toEqual([
    "bamberg-kulmbach.gpx",
    "bamberg-kulmbach-2.gpx",
  ]);
});

test.each([{ touch: false }, { accepts: false }])(
  "downloads with %o",
  async (options) => {
    device(options);
    await exportGpx([trip]);
    expect(share).not.toHaveBeenCalled();
    expect(downloads).toEqual(["bamberg-kulmbach.gpx"]);
  },
);

test("closing the share menu does nothing", async () => {
  fails("AbortError");
  const onTapNeeded = vi.fn();
  await exportGpx([trip], onTapNeeded);
  expect(onTapNeeded).not.toHaveBeenCalled();
  expect(downloads).toEqual([]);
});

test("asks for a new tap when the last one is too old", async () => {
  fails("NotAllowedError");
  const onTapNeeded = vi.fn<(retry: () => void) => void>();
  await exportGpx([trip], onTapNeeded);
  expect(downloads).toEqual([]);
  onTapNeeded.mock.calls[0]![0]();
  expect(share).toHaveBeenCalledTimes(2);
});

test("downloads when sharing fails", async () => {
  fails("DataError");
  await exportGpx([trip]);
  expect(downloads).toEqual(["bamberg-kulmbach.gpx"]);
});
