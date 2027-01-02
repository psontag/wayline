import { parseTrip, type Trip, WaylineError } from "@wayline/domain";

/** Path of the page in the web app that opens a trip link. */
export const TRIP_LINK_PATH = "/open";

/** More than any trip needs. Stops a small link from filling the memory. */
const MAX_BYTES = 5_000_000;

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  through: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = new Blob([bytes]).stream().pipeThrough(through).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("The trip in the link is too large");
    }
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** A link that carries the whole trip. Servers never see the part after #. */
export async function tripLink(appUrl: string, trip: Trip): Promise<string> {
  const json = new TextEncoder().encode(
    // tripFromLink sets it again.
    JSON.stringify({ ...trip, proposed: undefined }),
  );
  const bytes = await pipe(json, new CompressionStream("gzip"));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const text = btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return `${new URL(TRIP_LINK_PATH, appUrl).href}#${text}`;
}

const isHttps = (url: string) =>
  URL.canParse(url) && new URL(url).protocol === "https:";

/**
 * The trip in a link, as a new draft. Anyone can make a link, so it keeps
 * only safe websites and nothing about owners. The same link always gives the
 * same id.
 */
export async function tripFromLink(text: string): Promise<Trip> {
  try {
    const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = await pipe(bytes, new DecompressionStream("gzip"));
    const trip = parseTrip(JSON.parse(new TextDecoder().decode(json)));
    if (!trip.stages.length) throw new Error("The trip has no days");
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const id = [...hash.slice(0, 16)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const stages = trip.stages.map((stage) => {
      if (!stage.hotel?.website || isHttps(stage.hotel.website)) return stage;
      return { ...stage, hotel: { ...stage.hotel, website: undefined } };
    });
    return {
      ...trip,
      id: `chat-${id}`,
      owner: "",
      status: "draft",
      stages,
      // Kept, so a changed stage can go back to the one from the chat.
      proposed: stages,
      sharedWith: [],
      savedHotels: [],
      trains: [],
    };
  } catch (error) {
    throw new WaylineError("INVALID", `trip link: ${String(error)}`);
  }
}
