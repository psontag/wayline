import type { Trip } from "@wayline/domain";
import { gpxFileName, tripToGpx } from "@wayline/planner";

/**
 * Opens the share menu on touch devices that can share GPX files, and saves
 * the files everywhere else. Browsers only share right after a tap. When the
 * tap is too long ago, `onTapNeeded` gets a function to call from a new one.
 */
export async function exportGpx(
  trips: Trip[],
  onTapNeeded?: (retry: () => void) => void,
): Promise<void> {
  const files = gpxFiles(trips);
  if (!canShare(files)) return download(files);
  try {
    await navigator.share({ files });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    // The user closed the share menu, or it is still open.
    if (name === "AbortError" || name === "InvalidStateError") return;
    if (name === "NotAllowedError" && onTapNeeded) {
      onTapNeeded(() => void exportGpx(trips));
    } else {
      download(files);
    }
  }
}

function canShare(files: File[]): boolean {
  return (
    files.length > 0 &&
    matchMedia("(pointer: coarse)").matches &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files })
  );
}

/** One file per trip. Trips with the same name get a number. */
function gpxFiles(trips: Trip[]): File[] {
  const used = new Set<string>();
  return trips.map((trip) => {
    const base = gpxFileName(trip);
    let name = base;
    for (let n = 2; used.has(name); n++) {
      name = base.replace(/\.gpx$/, `-${n}.gpx`);
    }
    used.add(name);
    return new File([tripToGpx(trip)], name, { type: "application/gpx+xml" });
  });
}

function download(files: File[]): void {
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
  }
}
