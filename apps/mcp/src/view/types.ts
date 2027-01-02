import type { LonLat } from "@wayline/domain";

export type TripView = {
  name: string;
  days: {
    date: string;
    from: string;
    to: string;
    start: LonLat;
    end: LonLat;
    km: number;
    /** Meters */
    ascent: number;
    line: LonLat[];
    /** km and height in meters */
    profile: [number, number][];
    hotel?: {
      name: string;
      price?: string | undefined;
      url?: string | undefined;
      /** Only the town is known, not the address. */
      approximate: boolean;
    };
  }[];
};
