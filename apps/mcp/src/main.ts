// Local MCP server: plans trips with Wayline and draws them in the chat.
// Hotels come from the Booking.com connector, which Claude calls itself.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { Planning, PlanningError } from "./planning";

const VIEW = "ui://wayline/trip.html";
const MAP = "https://tiles.openfreemap.org";

const planning = new Planning(
  process.env.WAYLINE_DATA ??
    fileURLToPath(new URL("../../web/public/data", import.meta.url)),
);

const server = new McpServer(
  { name: "wayline", version: "0.0.0" },
  {
    instructions: `Plans bike trips over several days in Germany.

1. suggest_trips finds trips. Compare them in a few words and call show_trip for the one the user likes, or for the best fit.
2. For each night, search hotels with the Booking.com connector around the night's latitude and longitude, 5 km first. Small places have few hotels, so go up to 10 km. checkin and checkout come from the trip. Ask for the number of guests and the budget if you don't know them, and always pass both.
3. Let the user pick a hotel. Then call use_hotel with its name, coordinates, price and url exactly as Booking.com returned them. It ends the day at the hotel and routes both days again.
4. Nothing free or too expensive? other_stops lists other towns for that night. Search there too.

Take every distance, height, price and rating from a tool result. Never estimate them. Prices can change until booking. The user books on Booking.com. Nothing is saved in Wayline yet.`,
  },
);

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
});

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
      "Finds bike trips over several days from a town or station in Germany. Takes some seconds.",
    annotations: { readOnlyHint: true },
    inputSchema: {
      start: z.string().describe('Town or station, e.g. "Mannheim"'),
      date: z.iso.date().describe("First day, YYYY-MM-DD"),
      days: z.number().int().min(2).max(7),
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

const _meta = { ui: { resourceUri: VIEW } };

registerAppTool(
  server,
  "show_trip",
  {
    title: "Show trip",
    description:
      "Draws a trip in the chat: route on a map, days, hotels and elevation.",
    annotations: { readOnlyHint: true },
    inputSchema: { tripId },
    _meta,
  },
  ({ tripId }) =>
    answer(async () => ({
      ...text(planning.summary(tripId)),
      structuredContent: planning.view(tripId),
    })),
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
      return {
        ...text({
          ...result,
          ...(result.precision === "town" && {
            note: "The exact position is unknown. The day ends in the middle of the town. Tell the user.",
          }),
        }),
        structuredContent: planning.view(tripId),
      };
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

await server.connect(new StdioServerTransport());
