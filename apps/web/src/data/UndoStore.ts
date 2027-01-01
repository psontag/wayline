import { parseTrip, type Trip } from "@wayline/domain";
import { indexedDbOrMemory, type KeyValue } from "./LocalTripStore";

/** Versions of a trip to go back and forth to, oldest edit first. */
export type UndoHistory = { past: Trip[]; future: Trip[] };

type Stored = UndoHistory & {
  /** The saved trip the history belongs to. */
  updatedAt: string;
};

/** Steps kept per trip and direction. */
const STEPS = 20;
/** Trips with a history. The one edited longest ago goes first. */
const TRIPS = 10;
const RECENT = "meta:recent";
const TRIP = "trip:";

/** Undo history in browser storage, so it is there after a reload. */
export class UndoStore {
  private ready?: Promise<KeyValue>;

  constructor(private storage?: KeyValue) {}

  /** Undefined if there is none or the trip was changed somewhere else. */
  async get(trip: Trip): Promise<UndoHistory | undefined> {
    const stored = (await (await this.kv()).get(TRIP + trip.id)) as
      Stored | undefined;
    if (stored?.updatedAt !== trip.updatedAt) return undefined;
    return {
      past: stored.past.map(parseTrip),
      future: stored.future.map(parseTrip),
    };
  }

  /** Keeps the history of a trip as it was just saved. */
  async set(trip: Trip, { past, future }: UndoHistory): Promise<void> {
    const kv = await this.kv();
    const stored: Stored = {
      updatedAt: trip.updatedAt,
      past: past.slice(-STEPS),
      future: future.slice(-STEPS),
    };
    await kv.set(TRIP + trip.id, stored);
    const recent = ((await kv.get(RECENT)) as string[] | undefined) ?? [];
    if (recent[0] === trip.id) return;
    const ids = [trip.id, ...recent.filter((id) => id !== trip.id)];
    await kv.set(RECENT, ids.slice(0, TRIPS));
    await Promise.all(ids.slice(TRIPS).map((id) => kv.del(TRIP + id)));
  }

  async delete(id: string): Promise<void> {
    await (await this.kv()).del(TRIP + id);
  }

  private kv() {
    this.ready ??= this.storage
      ? Promise.resolve(this.storage)
      : indexedDbOrMemory("wayline-undo");
    return this.ready;
  }
}
