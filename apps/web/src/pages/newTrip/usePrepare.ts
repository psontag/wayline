import type { GenerateRequest } from "@wayline/domain";
import { useEffect } from "react";
import { useServices } from "../../data/ServicesProvider";

/** Wait this long after the last change, so changes don't load every area. */
const DELAY_MS = 600;

/** Loads the network for a request, while the user sets up the trip. */
export function usePrepareRequest(request: GenerateRequest | undefined) {
  const { generator } = useServices();
  // Only what decides the area: places and length.
  const key = request
    ? JSON.stringify([
        request.startStation?.coord,
        request.endStation?.coord,
        request.days,
        request.kmPerDay,
        request.dayShares,
      ])
    : undefined;
  useEffect(() => {
    if (!key || !request) return;
    const timer = setTimeout(() => generator.prepare(request), DELAY_MS);
    return () => clearTimeout(timer);
    // The key covers what matters of the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generator, key]);
}
