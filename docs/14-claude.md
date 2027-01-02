# Planning with Claude

`apps/mcp` is a local MCP server. Claude plans a trip with it, finds hotels through the Booking.com connector and moves the stops to them. The route shows on a map in the chat.

## How it works

| Tool | Does |
|---|---|
| `suggest_trips` | Runs the trip search for 1 to 7 days, also to a fixed end town. Returns towns, distances and the dates of each night. |
| `ride_to` | One day to a fixed place and back, e.g. a summit. Up to 3 rides, if possible with another way back. |
| `show_trip` | Draws the trip in the chat: map, elevation, days, hotels |
| `other_stops` | Other towns for a night, with the length of both days |
| `use_hotel` | Ends a day at a hotel, routes this and the next day again and draws the trip |

- `ride_to` finds places that are not towns through the place search of Transitous. Only the name is sent. Of places with the same name, the one nearest to the start counts.
- Claude calls Booking.com itself. Wayline never talks to it.
- With coordinates, the day ends at the hotel. Without them, the server looks for the name in the OSM hotels near the stop. Else the day ends in the middle of the town and the chat says so.
- A hotel over 15 km from the route is refused.
- Trips live in memory until the server stops. Nothing is saved until you open the trip in Wayline. Nothing is booked.
- The view is one HTML file. It loads map tiles from OpenFreeMap. If they are blocked, it draws the route without a map.

## Weather and trains

`src/outlook.ts` looks them up each time a trip is drawn, with the providers of the web app.

- Weather from Open-Meteo, up to 15 days ahead: one line per day and a label on the map.
- Trains from Transitous, between the home station and both ends of the trip. Without `home`, the start of the trip counts as home, so a one-way trip gets its train back.
- If a service fails or takes over 8 s, the trip shows without it and says so.

## Open in Wayline

The button below the map opens `/open#<trip>` in the browser. The whole trip is in the link, compressed, about 20 KB for 3 days. Servers never see the part after `#`. The browser is logged in to Wayline already, so the local server needs no access of its own.

- The page saves the trip as a draft and opens it. The same link opens the same trip again. A changed trip gives another link and another draft.
- Anyone can make such a link. `tripFromLink` in `packages/trips` checks it.
- If the browser has to log in first, the trip is cut off. The page then says to press the button again.
- `WAYLINE_URL` in Claude's entry sets the address. Without it there is no button.

## Set up

Needs route data in `apps/web/public/data` and the Claude app on the same computer. Claude Code shows the results as text only.

1. Run `pnpm claude:install` on a Mac. Run it again to update.
2. In Claude, choose **Developer > Reload MCP Configuration**, or restart it. The Developer menu shows after **Help > Troubleshooting > Enable Developer Mode**.
3. Connect Booking.com under Connectors.

The command builds the server and copies it to `~/Library/Application Support/Wayline/claude`. It adds the entry `wayline` to Claude's `claude_desktop_config.json` and leaves the rest as it is. The server reads the route data of the main checkout. `WAYLINE_DATA` in the entry sets the folder.

## Code

| Where | What |
|---|---|
| `src/server.ts` | The tools and what Claude is told about them |
| `src/planning.ts` | The trips of a chat |
| `src/view/` | The view in the chat |
| `packages/trips` | Requests, place search, routing and edits, shared with the web app |

`src/server.test.ts` plays a chat on the mock data. `apps/web/e2e/claude-view.spec.ts` opens the view in a browser.
