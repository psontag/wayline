# Architecture

Wayline runs on Cloudflare and in the browser. Everything is written in TypeScript.

## Overview

```
Browser (React SPA)
 ├─ UI: map, stage editor, elevation, weather
 ├─ Web Worker: planner (generation, stages, scoring, GPX)
 ├─ Web Worker: routing on the routing tiles (packages/router)
 ├─ weather → Open-Meteo
 └─ calls → Cloudflare Worker (one hostname, behind Access)
              ├─ static assets: the SPA and geodata (/data/*)
              ├─ /api: trips, discarded routes
              └─ storage: both in D1

GitHub Action (push to main) → Cloudflare setup → deploy
GitHub Action (monthly, pipeline change) → geodata → deploy
```

## Hosting

One Worker on its `workers.dev` hostname, behind Cloudflare Access. It serves:

- the SPA as static assets
- `/api`
- `/data/*`: geodata as static assets

Preview URLs are off. Deploy and setup: `docs/12-deploy.md`.

## Split between browser and Worker

| | Browser | Worker |
|---|---|---|
| Role | UI, planner and routing | Gateway, storage |
| CPU work | Heavy (in a Web Worker) | Light |
| Cache | Per user (IndexedDB) | none |

Heavy computation runs in the browser. The free Workers plan allows only about 10 ms CPU time per request.

## Providers

Adapters live in `packages/providers`.

| Data | Provider |
|---|---|
| Routing | Our router on the routing tiles (`packages/router`) |
| Weather | Open-Meteo |
| Hotels | OSM hotels in the static geodata |
| Route network | Preprocessed OSM data in the static geodata |

The planner only depends on interfaces from `packages/providers`.

## Caching

| Data | Shared cache | Browser cache | Key |
|---|---|---|---|
| Weather | none, the browser calls Open-Meteo | IndexedDB, 2 h | 0.1° cell |
| Geodata | Static assets, cached at the edge | IndexedDB per dataset version | dataset version |

Weather: fetch the full 16-day forecast once per 0.1° cell. The cells of a stage go out as one request.

Legs are stored in the trip. Each carries the provider and a profile hash with the router version.

## Errors

All API errors have one shape:

```ts
{ code, message, retryAfter? }
```

| Code | Meaning |
|---|---|
| `PROVIDER_UNAVAILABLE` | External provider failed or timed out |
| `RATE_LIMITED` | Too many requests. `retryAfter` in seconds. |
| `NOT_FOUND` | Unknown trip or file |
| `CONFLICT` | Trip changed since it was loaded |
| `INVALID` | Request failed validation |
| `UNAUTHORIZED` | No valid Access login |
| `INTERNAL` | A bug on the server. Logged there. |
| `NO_ROUTE` | No bike route between two points in the route data. Only the web app throws it. |
| `OFFLINE` | No connection. Only the web app throws it. |

How the UI shows each code: `13-errors.md`.

## API

- zod schemas in `packages/domain`
- `@hono/zod-validator` in the Worker
- typed Hono client `hc<AppType>` in the web app

| Endpoint | Use |
|---|---|
| `GET /api/me` | Current user |
| `GET /api/trips` | Own and shared trips |
| `GET /api/trips/:id` | Load a trip |
| `PUT /api/trips/:id` | Save a trip. Fails with `CONFLICT` if `updatedAt` doesn't match. |
| `DELETE /api/trips/:id` | Delete a trip |
| `GET/PUT /api/trips/:id/shares` | Emails a trip is shared with. Owner only. |
| `GET /api/discarded` | The user's discarded routes, newest first |
| `PUT/DELETE /api/discarded/:id` | Discard a route, bring it back |
| `GET /data/*` | Geodata (static assets) |

## Geodata

The data workflow builds it with `pnpm data:build` and caches the result per month, so OSM updates come in monthly. It loads OSM data (Geofabrik extracts) and writes files to `apps/web/public/data/<version>/`. Each file must stay under 25 MiB, and all static assets under 20,000 files.

| File | Format |
|---|---|
| `latest.json` | Names the current dataset version |
| `<version>/manifest.json` | Region, bbox and the list of tiles |
| `<version>/tiles/<x>_<y>.bin` | Route network of one 0.5° tile: nodes, edges with geometry and elevation. Packed, gzipped. |
| `<version>/route/<x>_<y>.bin`, `.geo.bin` | All bikeable ways of one 0.25° tile, for the router. Packed, gzipped. |
| `<version>/places/<x>_<y>.json` | Towns, stations and hotels of one tile. Towns and stations are in the tile of their network node. |
| `<version>/search.json` | Towns and stations on the network, with short keys. Used for place search. |
| `<version>/lines/{z}/{x}/{y}.pbf` | Vector tiles of the signed routes, for the map |
| `<version>/routes.json` | Name, class, length and bbox of each signed route |
| `<version>/route-stations.json` | Signed routes of 50 km or more: main line, length, ascent, scenery and the stations along it |
| `<version>/reach/<station>.json` | Train times from a home station to every station and back |

The browser loads only the network and place tiles near a trip (`TiledNetworkSource` in `packages/providers`). Place search loads `search.json`. The map loads the line tiles in view (`NetworkLayer` in `apps/web`). Node and edge ids are stable within one version. The pipeline is described in `pipeline/README.md`.

## Auth and storage

- Cloudflare Access protects the app. Allowed users are an email list.
- The Worker verifies the `Cf-Access-Jwt-Assertion` JWT and takes `owner` from its email.
- Trips are stored in D1.
- The app checks the `shares` table for shared trips. Sharing works only if the friend is also on the Access list.

## Frontend data flow

- The planner runs in a Web Worker via Comlink. A new edit cancels the running job.
- The new trip form loads the route network for its trip in the worker while the user fills it in.
- TanStack Query keys are per stage. Old data stays visible while new data loads.
- Selected stage, selected proposal and map view live in URL search params.

## Repo layout

pnpm monorepo:

```
packages/
  domain/      types and zod schemas
  providers/   adapters (fetch and parse)
  planner/     trip logic, depends only on interfaces
  ui/          design tokens and components
apps/
  web/         React SPA (Vite), planner in a Web Worker
  api/         Hono on Cloudflare Workers
pipeline/      OSM data pipeline (GitHub Action)
```

- Cache code is platform-specific and lives in the apps.
- `domain` and `planner` have no DOM or Cloudflare types in their tsconfig. The compiler enforces the boundary.

## Mobile

- PWA first. Capacitor if needed.
- Auth sits behind an interface.
- Running the planner in a Worker needs the $5 Workers plan.

## Tech stack

| Area | Choice |
|---|---|
| Language | TypeScript |
| Frontend | React, Vite |
| Routing (pages) | TanStack Router |
| Data loading | TanStack Query |
| Forms | TanStack Form with zod |
| Styling | Tailwind CSS v4, Radix UI, Lucide icons |
| Translation | i18next, react-i18next |
| Map | MapLibre GL JS via react-map-gl, OpenFreeMap tiles |
| Web Worker calls | Comlink |
| Geometry | Turf.js |
| API | Hono on Cloudflare Workers |
| Database | Cloudflare D1 |
| Auth | Cloudflare Access |
| Validation | zod |

## Free tier

Wayline stays on the Cloudflare free plan. The account has no payment method, so nothing can be billed.

- Only services that stop at their free limit: Workers, static assets, D1, Durable Objects, Access.
- No R2. It bills usage beyond its free allowance.
- Never subscribe to Workers Paid without setting billing notifications first.

## Later

- Custom domain
- OpenRouteService as fallback router (never used during generation)
- Rate limiter (Durable Object) and daily budget per provider
- Usage page (`/api/usage`)
