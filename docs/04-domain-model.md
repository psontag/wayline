# Domain model

## Entities

```
Trip
 ├─ settings
 ├─ proposed: Stage[]?
 ├─ trains: Connection[]
 └─ Stage[]
     ├─ start: Place
     ├─ end: Stop
     ├─ via: Place[]
     ├─ hotel: Hotel?
     └─ Leg[]
```

### Trip

| Field | Description |
|---|---|
| `id`, `name`, `owner` | |
| `schemaVersion` | Version of the stored trip format |
| `updatedAt` | Used for the conflict check on save (HTTP 409, `CONFLICT`) |
| `kind` | `one-way`, `multi-day-loop`, `route`, `day-loop` |
| `status` | Optional. `draft`: opened from a proposal and not kept. `completed`: ridden. See [Status](#status). |
| `startDate` | Optional. Without it, no dates or weather. |
| `settings` | See below |
| `stages` | Ordered list. A single route is a trip with one stage. |
| `proposed` | Optional. The stages as proposed, kept when a proposal is opened. A changed stage can go back to them. |
| `sharedWith` | Emails of friends who can view |
| `trains` | Saved train connections: `direction` (`there` or `back`), stations, local departure and arrival, changes, line names. Several per direction are fine. |

### Status

`tripGroup` gives the group a trip shows in:

| Group | When |
|---|---|
| Planned | A start date, and not completed |
| Want to ride | No start date |
| Completed | `status: completed` |
| Drafts | `status: draft` |

- Setting a date in the past completes a trip. Setting a later date or clearing the date removes the status.
- After the last day, a planned trip asks "Did you ride it?". Drafts never ask. Yes completes it. No clears the date.
- Every edit keeps a draft: it loses the status. So do Keep and sharing.
- A draft with a date is deleted 7 days after its last day or the last change, whichever is later. Without a date, 30 days after the last change. This happens when its owner loads the trip list.

### Settings

| Field | Description |
|---|---|
| `profile` | Routing profile, e.g. `touring`, `fast`, `scenic`, `quiet` |
| `kmPerDay` | Target distance per stage |
| `maxAscentPerDay` | Meters |
| `hotelBudget` | Price range |
| `startTime` | Start on the first day. Default 09:00. Later days start at 09:00. |
| `backBy` | Optional. Latest arrival on the last day. |
| `dayShares` | Optional. Share of a full day per stage, 0.25 to 1. Targets for km and ascent scale with it. Missing means full days. |
| `avgSpeed` | Default 18 km/h. Used for weather timing. |

The hotel rating filter (none, 7+, 8+, 9+) is a user preference, not a trip setting. It sits next to the Booking.com link.

### Stage

| Field | Description |
|---|---|
| `start` | Place. The end of the previous stage, or the trip start. |
| `end` | Stop |
| `via` | User-set via points. Each one is a join between two legs. |
| `hotel` | Selected hotel at the end. Empty on the last stage. |
| `legs` | Stored, see below. Generated stages have one leg per piece of up to 10 km. |
| `stats` | Distance, ascent, descent, surface mix |

### Place

A snapshot: coordinates, name and type (`station`, `town`, `junction`, `hotel`, `custom`). The OSM id is stored only as a hint.

### Stop

A place at a stage end, plus other places it could move to. The stored `locked` flag is not used.

### Leg

Route between two consecutive points of a stage.

| Field | Description |
|---|---|
| `from`, `to` | Coordinates |
| `geometry` | Encoded line with elevation |
| `distance`, `ascent`, `descent` | |
| `surface` | Share per surface type |
| `provider`, `profileHash` | Used for the cache key |

### Hotel

A snapshot: OSM id, name, coordinates, stars and website if known.

## Stored vs derived

A saved trip stores:

- trip fields and settings
- per stage: start, stop, via points, hotel snapshot
- legs: encoded geometry with elevation, stats, provider, profileHash

Opening a trip never calls the router. Legs are recomputed only on edit or on an explicit "Re-route".

Derived when shown: dates, weather, booking links.

## What updates when

| Change | Recomputed |
|---|---|
| Move or add a via point | The legs around it and the stats of that stage. The joins up to the first one 3 km away may go, further for a long drag. Never a via point, the start or the stop. The shortest way wins, where riding a road twice costs extra. If a road is still ridden twice, the via point may move up to 600 m to another road. |
| Remove a via point | The two legs next to it become one |
| Move a stop | Only the leg that passes the new stop, split at it. A day that gets over 35 % longer than the longer of the two was planned is routed anew through its via points, so it does not ride to the old stop and back. This and the next stage get new stats. A stop that is not the proposed one leaves the route first, so a place has the same route whatever the stop was. |
| Take another route | The stage's legs and stats from the generator's day, via points dropped. To the same stop, hotel and next stage stay. To another town, the stop moves, the hotel is the generator's pick and the next stage rides the generator's path on. |
| Revert a stage | Route, stop and hotel as proposed. The next stage starts at the proposed stop. |
| Select a hotel | Stop moves to the hotel. Same as moving a stop. |
| Change start date | Dates and weather |
| Change profile | Nothing until "Re-route" |
| Add or remove a stage | Re-cuts the stops |

After an edit, the UI shows downstream changes, e.g. "Day 3 now ends in Lichtenfels".

Stage dates: `startDate + stage index`.

Weather per stage uses the expected time at each point, from the stage start time and `avgSpeed`.

A stage is changed when its legs, stop or hotel differ from `proposed`. Old trips without `proposed` have no revert.

## Storage

D1 table `trips`: `id`, `owner` (email), `name`, `data` (trip as JSON), `summary` (`TripSummary` as JSON, for the trip list), `created_at`, `updated_at`. The trip is always loaded and saved as a whole. The D1 row limit is 2 MB, which is enough.

D1 table `shares`: `trip_id`, `email`, `created_at`. It holds `sharedWith`: the server fills `sharedWith` from it for the owner and stores the trip with an empty list.

D1 table `discarded`: `owner`, `id`, `data` (`Discarded` as JSON), `created_at`. One row per proposal the user doesn't want to see again: card title, towns, distance and its course as a line with a point about every 500 m. Only the user sees them.

Schema versions:

- `domain` has a zod schema per version and migration functions between them.
- The Worker migrates on read. The next save writes the new version.
