import {
  BedDouble,
  Bike,
  CalendarDays,
  CircleCheck,
  Clock,
  CloudRain,
  CloudSun,
  Euro,
  EyeOff,
  FilePen,
  Heart,
  List,
  Map as MapIcon,
  MapPin,
  MoveHorizontal,
  Repeat,
  Route,
  Signpost,
  SlidersHorizontal,
  Star,
  Sunset,
  Thermometer,
  TrainFront,
  TrendingUp,
  UmbrellaOff,
  Users,
  Waypoints,
  Wind,
} from "lucide-react";

/** One icon per stat. Each icon has only this meaning. See docs/07-design-system.md. */
export const statIcons = {
  distance: MoveHorizontal,
  ascent: TrendingUp,
  ridingTime: Clock,
  signed: Signpost,
  beds: BedDouble,
  stars: Star,
  rain: CloudRain,
  dry: UmbrellaOff,
  wind: Wind,
  temperature: Thermometer,
  daylight: Sunset,
  train: TrainFront,
  dates: CalendarDays,
  budget: Euro,
};

export type StatIcon = keyof typeof statIcons;

/** One icon per kind of panel section, on every screen. See docs/07-design-system.md. */
export const sectionIcons = {
  dates: CalendarDays,
  trip: Bike,
  days: List,
  trains: TrainFront,
  ride: Route,
  way: Waypoints,
  loops: Repeat,
  routes: Signpost,
  stop: MapPin,
  hotel: BedDouble,
  weather: CloudSun,
  areas: MapIcon,
  wanted: Heart,
  completed: CircleCheck,
  drafts: FilePen,
  shared: Users,
  discarded: EyeOff,
  more: SlidersHorizontal,
};

export type SectionIcon = keyof typeof sectionIcons;
