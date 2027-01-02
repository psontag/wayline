import type { LonLat } from "@wayline/domain";

export type DayWeather = {
  /** A point on the way, for the map. */
  at: LonLat;
  sky: "sun" | "partly" | "clouds" | "rain";
  /** °C on the way */
  min: number;
  max: number;
  /** mm, the wettest hour. 0 when dry. */
  rain: number;
  wind: "head" | "tail" | "cross" | "calm";
  windKmh: number;
};

export type TrainView = {
  /** there: to the start. back: from the end. */
  direction: "there" | "back";
  from: string;
  to: string;
  /** Search on bahn.de. */
  url: string;
  /** The timetable did not answer. */
  failed?: boolean;
  /** Missing when the timetable has none. */
  best?: {
    /** Local time "YYYY-MM-DDTHH:MM" */
    departure: string;
    arrival: string;
    changes: number;
    lines: string[];
    /** A bike needs a reservation. */
    reservation: boolean;
  };
};

export type TripView = {
  name: string;
  /** Opens the trip in Wayline. Missing without an address of Wayline. */
  link?: string;
  trains: TrainView[];
  /** Weather of a ride there and back. Other trips have it per day. */
  weather?: DayWeather;
  /** Why there is no weather: too early, or the service failed. */
  noWeather?: { from: string } | "failed";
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
    weather?: DayWeather;
    hotel?: {
      name: string;
      price?: string | undefined;
      url?: string | undefined;
      /** Only the town is known, not the address. */
      approximate: boolean;
    };
  }[];
};
