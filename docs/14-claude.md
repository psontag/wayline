# Planning with Claude

Prototype. `apps/mcp` is a local MCP server. Claude plans a trip with it, finds hotels through the Booking.com connector and moves the stops to them. The route shows on a map in the chat.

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
- Trips live in memory until the server stops. Nothing is saved in Wayline and nothing is booked.
- The view is one HTML file. It loads map tiles from OpenFreeMap. If they are blocked, it draws the route without a map.

## Set up

Needs route data in `apps/web/public/data` and the Claude app on the same computer. Claude Code shows the results as text only.

1. Run `pnpm --filter @wayline/mcp build`.
2. In Claude, connect Booking.com under Connectors.
3. Add the server to `~/Library/Application Support/Claude/claude_desktop_config.json`, with absolute paths:

```json
{
  "mcpServers": {
    "wayline": {
      "command": "/path/to/node",
      "args": ["/path/to/wayline/apps/mcp/dist/server.js"]
    }
  }
}
```

4. Load it: **Developer > Reload MCP Configuration**, or restart Claude. Do this after each new build, too. The Developer menu shows after **Help > Troubleshooting > Enable Developer Mode**.

`WAYLINE_DATA` sets another data folder.
