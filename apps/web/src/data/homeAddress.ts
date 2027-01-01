import { LonLat } from "@wayline/domain";
import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

const storageKey = "wayline.homeAddress";
const HomeAddress = z.object({ name: z.string(), coord: LonLat });
export type HomeAddress = z.infer<typeof HomeAddress>;

const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
}

/** The stored address. Undefined if there is none or it can't be read. */
export function parseHomeAddress(text: string): HomeAddress | undefined {
  try {
    return HomeAddress.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}

/** Where rides from home start and end. Optional. Stored per browser. */
export function useHomeAddress(): [
  HomeAddress | undefined,
  (address: HomeAddress | undefined) => void,
] {
  const text = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read,
    () => "",
  );
  const address = useMemo(() => parseHomeAddress(text), [text]);
  const set = (next: HomeAddress | undefined) => {
    try {
      if (next) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch {
      // Private mode: nothing is stored.
    }
    for (const listener of listeners) listener();
  };
  return [address, set];
}
