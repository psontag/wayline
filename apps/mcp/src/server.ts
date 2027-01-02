// Local MCP server: plans trips with Wayline and draws them in the chat.
// Hotels come from the Booking.com connector, which Claude calls itself.
import { readFile } from "node:fs/promises";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { tripLink } from "@wayline/trips";
import { type Planning, PlanningError } from "./planning";
import type { TripView } from "./view/types";

const VIEW = "ui://wayline/trip.html";
const MAP = "https://tiles.openfreemap.org";

/** `appUrl` is the address of Wayline, for the button that opens a trip. */
export function createServer(planning: Planning, appUrl?: string): McpServer {
  const server = new McpServer(
    { name: "wayline", version: "0.0.0" },
    {
      instructions: `Plans bike trips of one or more days in Germany. Use it for every bike route the user asks for, before any other route planner.

1. suggest_trips finds trips of 1 to 7 days. ride_to plans one day to a fixed place and back. Compare the results in a few words and call show_trip for the one the user likes, or for the best fit. Say so when a day is long or has a lot of climbing.
2. Trips over several days: for each night, search hotels with the Booking.com connector around the night's latitude and longitude, 5 km first. Small places have few hotels, so go up to 10 km. checkin and checkout come from the trip. Ask for the number of guests and the budget if you don't know them, and always pass both.
3. Let the user pick a hotel. Then call use_hotel with its name, coordinates, price and url exactly as Booking.com returned them. It ends the day at the hotel and routes both days again.
4. Nothing free or too expensive? other_stops lists other towns for that night. Search there too.

Weather and trains come with show_trip and use_hotel. Forecasts reach 15 days ahead. Point out rain, strong headwind and trains where a bike needs a reservation. If the user lives somewhere else than the start, pass home to show_trip.

Take every distance, height, price, rating, temperature and train from a tool result. Never estimate them. Prices can change until booking. The user books on Booking.com. ${
        appUrl
          ? "Below the map is a button that opens the trip in Wayline and keeps it there as a draft. Mention it when the trip is ready."
          : "Nothing is saved in Wayline."
      }`,
    },
  );

  const text = (value: unknown) => ({
    content: [{ type: "text" as const, text: JSON.stringify(value) }],
  });

  /** The trip for Claude to read and for the view to draw. */
  async function drawn(tripId: string, more: object, home?: string) {
    const outlook = await planning.outlook(tripId, home);
    const { weather, noWeather, trains } = outlook;
    const link =
      appUrl && (await tripLink(appUrl, planning.tripToKeep(tripId)));
    const view: TripView = {
      ...planning.view(tripId, outlook),
      ...(link && { link }),
    };
    return {
      ...text({
        ...more,
        // Per day, without the place on the map.
        weather: weather.map((w) => w && { ...w, at: undefined }),
        noWeather,
        trains,
      }),
      structuredContent: view,
    };
  }

  /** Errors Claude can act on become a tool result. */
  async function answer<T>(run: () => Promise<T>) {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof PlanningError)) console.error(error);
      const message =
        error instanceof PlanningError
          ? error.message
          : "Wayline could not plan this. Nothing changed.";
      return { ...text(message), isError: true };
    }
  }

  const tripId = z.string().describe("tripId from suggest_trips");
  const day = z.number().int().min(1).describe("Day of the trip, from 1");

  server.registerTool(
    "suggest_trips",
    {
      title: "Suggest trips",
      description:
        "Finds bike trips of 1 to 7 days from a town or station in Germany: loops, rides with a train home, or to an end town. For one day to a place and back, use ride_to. Takes some seconds.",
      annotations: { readOnlyHint: true },
      inputSchema: {
        start: z.string().describe('Town or station, e.g. "Mannheim"'),
        end: z
          .string()
          .optional()
          .describe("Town or station where the trip ends, if it is fixed"),
        date: z.iso.date().describe("First day, YYYY-MM-DD"),
        days: z.number().int().min(1).max(7),
        kmPerDay: z.number().min(20).max(150).default(60),
        maxAscentPerDay: z.number().min(100).max(3000).default(900),
        finish: z
          .enum(["any", "start", "train"])
          .default("any")
          .describe("start: a loop. train: ends at another station."),
      },
    },
    (search) => answer(async () => text(await planning.suggest(search))),
  );

  server.registerTool(
    "ride_to",
    {
      title: "Ride to a place and back",
      description:
        "Plans one day from a town to a fixed place and back, e.g. a summit, lake, castle or town. Returns up to 3 rides, if possible with another way back. Takes some seconds.",
      annotations: { readOnlyHint: true, openWorldHint: true },
      inputSchema: {
        start: z.string().describe('Town or station, e.g. "Karlsruhe"'),
        destination: z
          .string()
          .describe('Name of the place only, e.g. "Hornisgrinde"'),
        date: z.iso.date().optional().describe("YYYY-MM-DD, if known"),
      },
    },
    (search) => answer(async () => text(await planning.rideTo(search))),
  );

  const _meta = { ui: { resourceUri: VIEW } };

  registerAppTool(
    server,
    "show_trip",
    {
      title: "Show trip",
      description:
        "Draws a trip in the chat: route on a map, days, hotels, elevation, weather and trains.",
      annotations: { readOnlyHint: true },
      inputSchema: {
        tripId,
        home: z
          .string()
          .optional()
          .describe(
            "Station the user travels from and back to. Without it, the start of the trip.",
          ),
      },
      _meta,
    },
    ({ tripId, home }) =>
      answer(async () => drawn(tripId, await planning.summary(tripId), home)),
  );

  server.registerTool(
    "other_stops",
    {
      title: "Other stops",
      description:
        "Other towns where a day can end, with the length of this and the next day.",
      annotations: { readOnlyHint: true },
      inputSchema: { tripId, day },
    },
    ({ tripId, day }) =>
      answer(async () => text(await planning.otherStops(tripId, day))),
  );

  registerAppTool(
    server,
    "use_hotel",
    {
      title: "Use hotel",
      description:
        "Ends a day at a hotel from Booking.com, routes this and the next day again and draws the trip. Returns the trip before and after. Does not book.",
      inputSchema: {
        tripId,
        day,
        name: z.string().describe("Name as on Booking.com"),
        town: z
          .string()
          .optional()
          .describe("Town of the hotel. Needed if it is not the day's stop."),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z
          .number()
          .min(-180)
          .max(180)
          .optional()
          .describe("Only as returned by Booking.com. Never guess a position."),
        price: z
          .string()
          .optional()
          .describe('Price as returned, with currency, e.g. "94 €"'),
        url: z.url({ protocol: /^https$/ }).optional(),
      },
      _meta,
    },
    ({ tripId, day, price, ...hotel }) =>
      answer(async () => {
        const result = await planning.useHotel(tripId, day, hotel, price);
        return drawn(tripId, {
          ...result,
          ...(result.precision === "town" && {
            note: "The exact position is unknown. The day ends in the middle of the town. Tell the user.",
          }),
        });
      }),
  );

  registerAppResource(server, "Trip", VIEW, {}, async () => ({
    contents: [
      {
        uri: VIEW,
        mimeType: RESOURCE_MIME_TYPE,
        text: await readFile(new URL("view.html", import.meta.url), "utf8"),
        _meta: {
          ui: { csp: { connectDomains: [MAP], resourceDomains: [MAP] } },
        },
      },
    ],
  }));

  return server;
}
