import type { LonLat } from "@wayline/domain";

export type TripView = {
  name: string;
  /** Opens the trip in Wayline. Missing without an address of Wayline. */
  link?: string;
  /** One day: the first of `days` is the way there, the second the way back. */
  thereAndBack: boolean;
  days: {
    date?: string | undefined;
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
